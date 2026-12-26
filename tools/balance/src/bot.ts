/**
 * Joueur attentif : il essaie vraiment les synergies au lieu de les deviner.
 *
 * - Placement : chaque bâtiment va là où le bilan calculé du royaume (`kingdomScore`, auras,
 *   bords et parcelles compris) est le meilleur, et le domaine est réorganisé à chaque manche.
 * - Achat : chaque offre payable est essayée en vrais combats contre quelques adversaires de la
 *   manche ; il prend celle qui améliore le plus l'issue par Sceau (fusion, nouvelle parcelle et
 *   remplacement d'un bâtiment faible compris).
 * - `favourites` : bâtiments achetés dès que possible, tirés au sort par run par le simulateur.
 */
import {
  averageDps,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  buy,
  type Cell,
  chooseRelic,
  computeKingdom,
  DEFAULT_RULES,
  type DefLookup,
  deriveSeed,
  EFFECTS,
  type GlobalEffect,
  isEliteRound,
  type KingdomInput,
  type KingdomPlot,
  type KingdomSetup,
  kingdomHp,
  levelUpCandidates,
  move,
  nextRerollCost,
  type Placement,
  pickOpponent,
  playerKingdom,
  RESOURCES,
  type Resource,
  Rng,
  type Rotation,
  RUN_RULES,
  type RunContext,
  type RunState,
  type RuntimeAction,
  reroll,
  resolveEvent,
  type ShapeId,
  type Status,
  sell,
  shapeCells,
  simulateCombat,
} from '@kingsplot/engine'

type Spot = { origin: Cell; rotation: Rotation }
const cellKey = (x: number, y: number) => y * BOARD_WIDTH + x

/** Toutes les poses d'une forme sur le plateau, sans les rotations équivalentes. */
const POSES = new Map<ShapeId, { spot: Spot; cells: number[] }[]>()
export function poses(shape: ShapeId): { spot: Spot; cells: number[] }[] {
  const known = POSES.get(shape)
  if (known) return known
  const out: { spot: Spot; cells: number[] }[] = []
  const seen = new Set<string>()
  for (const rotation of [0, 1, 2, 3] as Rotation[]) {
    const cells = shapeCells(shape, rotation)
    const id = JSON.stringify(cells)
    if (seen.has(id)) continue
    seen.add(id)
    for (let y = 0; y < BOARD_HEIGHT; y++) {
      for (let x = 0; x < BOARD_WIDTH; x++) {
        if (cells.some((c) => c.x + x >= BOARD_WIDTH || c.y + y >= BOARD_HEIGHT)) continue
        out.push({
          spot: { origin: { x, y }, rotation },
          cells: cells.map((c) => cellKey(c.x + x, c.y + y)),
        })
      }
    }
  }
  POSES.set(shape, out)
  return out
}
const cellsAt = (shape: ShapeId, p: Spot) =>
  shapeCells(shape, p.rotation).map((c) => cellKey(c.x + p.origin.x, c.y + p.origin.y))

// ── Bilan théorique d'un royaume (placement seulement) ──────────────────────────────────────

/** Valeur approchée d'une charge, en dégâts : sert à comparer des placements, pas des achats. */
const STATUS_VALUE: Record<Status, number> = {
  burn: 2,
  plague: 1.5,
  siege: 2,
  morale: 1,
  vigilance: 1.5,
  smoke: 1.5,
  fervor: 1,
}
function actionValue(a: RuntimeAction): number {
  switch (a.type) {
    case 'applyStatus':
      return a.amount * STATUS_VALUE[a.status]
    case 'gainArmor':
    case 'heal':
      return a.amount
    case 'gainResource':
    case 'stealResource':
    case 'drainResource':
      return a.amount * 0.8
    case 'empower':
      return a.uids.length > 0 ? a.amount : 0
    case 'triggerBuildings':
      return a.uids.length * 3
    case 'chance':
      return (
        a.p * a.success.reduce((n, x) => n + actionValue(x), 0) +
        (1 - a.p) * a.failure.reduce((n, x) => n + actionValue(x), 0)
      )
    case 'sacrifice':
      return -a.amount
    default:
      return 1
  }
}

export function kingdomScore(setup: KingdomSetup): number {
  const need: Record<Resource, number> = { food: 0, gold: 0, wood: 0, stone: 0 }
  for (const a of setup.actives) {
    for (const c of a.costs) need[c.resource] += (c.amount * 1000) / a.cooldownMs
  }
  const fed = {} as Record<Resource, number>
  let score = setup.maxHp / 30
  for (const r of RESOURCES) {
    const supply =
      setup.production[r] + DEFAULT_RULES.baseRegen[r] + DEFAULT_RULES.startingStock[r] / 30
    fed[r] = need[r] > 0 ? Math.min(1, supply / need[r]) : 1
    score += 0.3 * Math.min(supply, need[r]) + 0.05 * supply + setup.maxStockBonus[r] * 0.002
  }
  for (const { action } of setup.combatStart) score += actionValue(action) / 30
  score += setup.defense.healingPct + setup.defense.incomingDamageFlat
  for (const a of setup.actives) {
    const paid = a.costs.reduce((n, c) => Math.min(n, fed[c.resource]), 1)
    const perSecond = 1000 / a.cooldownMs
    let value = averageDps(a, DEFAULT_RULES)
    for (const x of a.onTrigger) value += actionValue(x) * perSecond
    for (const x of a.onHit) value += actionValue(x) * perSecond * 0.8
    const atk = a.attack
    if (atk) {
      for (const x of a.onCrit) value += actionValue(x) * perSecond * Math.min(1, atk.critChance)
      value += atk.missAccuracy * (1 - Math.min(1, atk.accuracy)) * averageDps(a, DEFAULT_RULES)
      if (atk.magic || atk.ignoreArmor) value *= 1.15
    }
    score += value * paid
  }
  return score
}

// ── Joueur ──────────────────────────────────────────────────────────────────────────────────

export interface Player {
  ctx: RunContext
  defs: DefLookup
  favourites: ReadonlySet<string>
}

const FOES = 4
/** Adversaires d'essai de la manche, tirés avec une autre graine que le vrai adversaire. */
function panel(state: RunState, ctx: RunContext): KingdomInput[] {
  const elite = isEliteRound(state, ctx)
  const shapeOf = (id: string) => ctx.catalog.plots.find((p) => p.id === id)?.shape
  return Array.from({ length: FOES }, (_, i) => {
    const seed = deriveSeed(state.seed, 'panel', i)
    const foe = pickOpponent(ctx.catalog.opponents ?? [], seed, state.round, elite, shapeOf)
    if (!foe) throw new Error("Réserve d'adversaires vide")
    return { placements: foe.placements, plots: foe.plots ?? [] }
  })
}

/** Issue moyenne contre `foes` : écart de PV final (÷ 100), plus un bonus pour la victoire. */
function trial(
  me: KingdomInput,
  foes: readonly KingdomInput[],
  defs: DefLookup,
  baseHp: number,
): number {
  let total = 0
  foes.forEach((b, i) => {
    const r = simulateCombat({
      seed: 77 + i,
      a: me,
      b,
      defs,
      rules: { baseHp, snapshotEveryTicks: 0 },
    })
    total += (r.final.A.hp - r.final.B.hp) / 100
    total += r.winner === 'A' ? 0.3 : r.winner === 'B' ? -0.3 : 0
  })
  return total / foes.length
}

/** Note d'un état de la run : son issue moyenne contre les adversaires d'essai. */
function judge(state: RunState, { ctx, defs }: Player): (s: RunState) => number {
  const foes = panel(state, ctx)
  const baseHp = kingdomHp(ctx.rules ?? RUN_RULES, state.round)
  return (s) => trial(playerKingdom(s, ctx), foes, defs, baseHp)
}

const plotShape = (ctx: RunContext, id: string): ShapeId => {
  const p = ctx.catalog.plots.find((x) => x.id === id)
  if (!p) throw new Error(id)
  return p.shape
}
function landOf(state: RunState, ctx: RunContext): Set<number> {
  return new Set(state.plots.flatMap((p) => cellsAt(plotShape(ctx, p.plotId), p)))
}
const adjacentCells = (c: number) => {
  const x = c % BOARD_WIDTH
  return [
    ...(x > 0 ? [c - 1] : []),
    ...(x < BOARD_WIDTH - 1 ? [c + 1] : []),
    c - BOARD_WIDTH,
    c + BOARD_WIDTH,
  ]
}

/** Meilleure pose de `item` parmi les cases `land` libres, au bilan théorique. */
export function bestPose(
  others: readonly Placement[],
  item: Omit<Placement, 'origin' | 'rotation'>,
  land: ReadonlySet<number>,
  plots: readonly KingdomPlot[],
  effects: readonly GlobalEffect[],
  defs: DefLookup,
): (Spot & { score: number }) | null {
  const taken = new Set(others.flatMap((p) => cellsAt(defs(p.buildingId).shape, p)))
  let best: (Spot & { score: number }) | null = null
  for (const { spot, cells } of poses(defs(item.buildingId).shape)) {
    if (!cells.every((c) => land.has(c) && !taken.has(c))) continue
    const setup = computeKingdom(
      [...others, { ...item, ...spot }],
      defs,
      EFFECTS,
      DEFAULT_RULES,
      effects,
      plots,
    )
    // À bilan égal, on reste compact : les contacts servent aux achats suivants.
    const touching = cells.flatMap(adjacentCells).filter((c) => taken.has(c)).length
    const score = kingdomScore(setup) + touching * 0.01
    if (!best || score > best.score) best = { ...spot, score }
  }
  return best
}

/** Réorganise : chaque bâtiment est repris et reposé au meilleur endroit libre (une passe). */
export function tidy(
  start: readonly Placement[],
  land: ReadonlySet<number>,
  plots: readonly KingdomPlot[],
  effects: readonly GlobalEffect[],
  defs: DefLookup,
): Placement[] {
  let all = [...start]
  for (const { uid } of start) {
    const item = all.find((p) => p.uid === uid)
    if (!item) continue
    const others = all.filter((p) => p.uid !== uid)
    const pose = bestPose(others, item, land, plots, effects, defs)
    if (pose) all = [...others, { ...item, origin: pose.origin, rotation: pose.rotation }]
  }
  return all
}

function spotFor(state: RunState, player: Player, id: string): Spot | null {
  const { ctx, defs } = player
  const k = playerKingdom(state, ctx)
  const item = { uid: '__new__', buildingId: id, level: 1 }
  return bestPose(k.placements, item, landOf(state, ctx), k.plots, k.effects, defs)
}

/** Poses d'une parcelle qui touchent le domaine, les plus compactes d'abord. */
function plotSpots(state: RunState, ctx: RunContext, id: string, n: number): Spot[] {
  const land = landOf(state, ctx)
  return poses(plotShape(ctx, id))
    .filter(({ cells }) => !cells.some((c) => land.has(c)))
    .map(({ spot, cells }) => ({
      spot,
      touch: cells.flatMap(adjacentCells).filter((c) => land.has(c)).length,
    }))
    .filter((x) => x.touch > 0)
    .sort((a, b) => b.touch - a.touch)
    .slice(0, n)
    .map((x) => x.spot)
}

/** États atteignables en achetant l'offre `index` : fusion, pose, parcelle + pose, remplacement. */
function purchases(state: RunState, player: Player, index: number): RunState[] {
  const { ctx, favourites } = player
  const offer = state.shop[index]
  if (!offer || offer.sold || offer.price > state.seals) return []
  if (offer.kind === 'plot') {
    // La parcelle seule vaut par la réorganisation qu'elle permet (bonus de parcelle).
    return plotSpots(state, ctx, offer.id, 2).flatMap((spot) => {
      const r = buy(state, ctx, index, { to: 'board', ...spot })
      return r.ok ? [rearranged(r.state, player)] : []
    })
  }
  const twin = [...state.buildings, ...state.reserve].find(
    (b) => b.buildingId === offer.id && b.level === 1,
  )
  if (twin) {
    const r = buy(state, ctx, index, { to: 'merge', targetUid: twin.uid })
    return r.ok ? [climb(r.state, ctx)] : []
  }
  const place = (s: RunState): RunState[] => {
    const spot = spotFor(s, player, offer.id)
    const r = spot && buy(s, ctx, index, { to: 'board', ...spot })
    return r?.ok ? [r.state] : []
  }
  const direct = place(state)
  if (direct.length > 0) return direct
  const out: RunState[] = []
  state.shop.forEach((p, i) => {
    if (p.kind !== 'plot' || p.sold || p.price + offer.price > state.seals) return
    for (const spot of plotSpots(state, ctx, p.id, 3)) {
      const r = buy(state, ctx, i, { to: 'board', ...spot })
      if (r.ok) out.push(...place(r.state))
    }
  })
  const weakest = state.buildings
    .filter((b) => !favourites.has(b.buildingId))
    .map((b) => ({ b, worth: priceOf(ctx, b.buildingId) * 2 ** (b.level - 1) }))
    .sort((x, y) => x.worth - y.worth)
    .slice(0, 3)
  for (const { b } of weakest) {
    const r = sell(state, ctx, b.uid)
    if (r.ok) out.push(...place(r.state))
  }
  return out
}
const priceOf = (ctx: RunContext, id: string) =>
  [...ctx.catalog.buildings, ...(ctx.catalog.evolutions ?? [])].find((b) => b.id === id)?.price ?? 0

/** Fusionne les paires de même niveau créées par un achat (deux niveaux 2 font un niveau 3). */
function climb(state: RunState, ctx: RunContext): RunState {
  const all = [...state.buildings, ...state.reserve]
  for (const a of all) {
    if (a.level >= RUN_RULES.maxLevel) continue
    const b = all.find(
      (x) => x.uid !== a.uid && x.buildingId === a.buildingId && x.level === a.level,
    )
    if (!b) continue
    const r = move(state, ctx, b.uid, { to: 'merge', targetUid: a.uid })
    if (r.ok) return climb(r.state, ctx)
  }
  return state
}

/** Le domaine, bâtiments reposés au mieux. */
export function rearranged(state: RunState, player: Player): RunState {
  const { ctx, defs } = player
  const k = playerKingdom(state, ctx)
  const placed = tidy(k.placements, landOf(state, ctx), k.plots, k.effects, defs)
  // Même jeu de bâtiments, sur des cases libres du domaine : on écrit les positions directement.
  const at = new Map(placed.map((p) => [p.uid, p]))
  return {
    ...state,
    buildings: state.buildings.map((b) => {
      const p = at.get(b.uid)
      return p ? { ...b, origin: p.origin, rotation: p.rotation } : b
    }),
  }
}

/** Pose les bâtiments de la réserve (cadeaux d'événements) quand il y a la place. */
function fromReserve(state: RunState, player: Player): RunState {
  let s = climb(state, player.ctx)
  for (const b of s.reserve) {
    const spot = spotFor(s, player, b.buildingId)
    const r = spot && move(s, player.ctx, b.uid, { to: 'board', ...spot })
    if (r?.ok) s = r.state
  }
  return s
}

export function playShop(state: RunState, player: Player): RunState {
  const { ctx, favourites } = player
  const value = judge(state, player)
  let s = fromReserve(state, player)
  let current = value(s)
  let rerolls = 0
  for (let step = 0; step < 40; step++) {
    let best: { s: RunState; v: number; score: number } | null = null
    for (let i = 0; i < s.shop.length; i++) {
      const offer = s.shop[i]
      if (!offer) continue
      const wanted = offer.kind === 'building' && favourites.has(offer.id)
      for (const next of purchases(s, player, i)) {
        const v = value(next)
        const gain = v - current
        if (gain <= 0.01 && !wanted) continue
        const score = gain / Math.max(1, s.seals - next.seals) ** 0.7 + (wanted ? 10 : 0)
        if (!best || score > best.score) best = { s: next, v, score }
      }
    }
    if (best) {
      s = best.s
      current = best.v
      continue
    }
    if (rerolls >= 3 || s.seals < nextRerollCost(s, ctx) + 4) break
    const r = reroll(s, ctx)
    if (!r.ok) break
    s = r.state
    rerolls++
  }
  const neat = rearranged(fromReserve(s, player), player)
  return value(neat) >= value(s) - 0.02 ? neat : s
}

export function playReward(state: RunState, player: Player): RunState {
  const { ctx } = player
  const value = judge(state, player)
  let best: { id: string | null; v: number } = { id: null, v: Number.NEGATIVE_INFINITY }
  for (const id of state.relicChoices) {
    const v = value({ ...state, relics: [...state.relics, id] })
    if (v > best.v) best = { id, v }
  }
  const r = chooseRelic(state, ctx, best.id)
  if (!r.ok) throw new Error(r.reason)
  return r.state
}

/** Choix d'événement au hasard parmi les choix permis (même règle pour les deux joueurs). */
export function playEvent(state: RunState, ctx: RunContext): RunState {
  const event = ctx.catalog.events?.find((e) => e.id === state.event)
  const rng = new Rng(deriveSeed(state.seed, state.round, 'choice'))
  const order = (event?.choices ?? []).map((_, i) => ({ i, k: rng.next() }))
  const target = levelUpCandidates(state, ctx).sort(
    (a, b) => priceOf(ctx, b.buildingId) - priceOf(ctx, a.buildingId),
  )[0]?.uid
  for (const { i } of order.sort((a, b) => a.k - b.k)) {
    const r = resolveEvent(state, ctx, i, target)
    if (r.ok) return r.state
  }
  throw new Error(`Aucun choix possible pour ${state.event}`)
}
