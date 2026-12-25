/**
 * Simulation de runs complètes par un joueur automatique, pour comparer des réglages de départ
 * et des générateurs d'adversaires.
 *
 *   pnpm --filter @kingsplot/balance runs -- --exp starts [--opp generated] [--runs 60]
 *   pnpm --filter @kingsplot/balance runs -- --exp opponents [--runs 60]
 *   pnpm --filter @kingsplot/balance runs -- --exp plotEffects --opp pool [--runs 60]
 *
 * Le joueur automatique achète ce qu'il peut payer en préférant la rareté, les doublons à
 * fusionner, la faction et les producteurs des ressources qui lui manquent ; il place chaque
 * bâtiment au contact des autres, achète une parcelle quand il manque de place et relance la
 * caravane deux fois au plus par manche. Le contenu est entièrement débloqué.
 *
 * Mesures : victoires par run, runs gagnées (10 victoires), défaites des 3 premières manches,
 * part des déclenchements sautés faute de ressources (« famine ») et défaites par manche.
 */
import { pathToFileURL } from 'node:url'
import { buildings, opponents, plots, relics } from '@kingsplot/data'
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  buildingCells,
  buy,
  type Cell,
  canPlace,
  canPlacePlot,
  chooseRelic,
  createRun,
  deriveSeed,
  fight,
  footprint,
  generateOpponent,
  type Opponent,
  type OpponentBoard,
  opponentBudget,
  opponentFor,
  PLAYABLE_FACTIONS,
  PLOTS,
  type Placement,
  type PlayableFaction,
  pickByRarity,
  plotCells,
  plotPool,
  Rng,
  type Rotation,
  RUN_RULES,
  type RunCatalog,
  type RunContext,
  type RunState,
  rarityWeights,
  reroll,
  rerollCost,
} from '@kingsplot/engine'

const argNum = (name: string, def: number) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? Number(process.argv[i + 1]) : def
}
const argStr = (name: string, def: string) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? (process.argv[i + 1] ?? def) : def
}
const RUNS = argNum('runs', 60)

export type OpponentMode = 'generated' | 'paidPlots' | 'paidPlotsEco' | 'ghosts' | 'pool'
const OPPONENT_LABELS: Record<OpponentMode, string> = {
  generated: 'Générateur actuel',
  paidPlots: 'Générateur qui paie ses parcelles',
  paidPlotsEco: 'Parcelles payées + règles d’économie',
  ghosts: 'Royaumes « prêts » (ghosts de runs)',
  pool: 'Réserve d’adversaires du jeu (opponents.json)',
}

export interface Config {
  name: string
  /** Parcelles offertes en plus de la Village Square (3×2). */
  extraPlots?: string[]
  /** Bâtiments posés gratuitement au départ. */
  starters?: string[]
  /** Chaque caravane contient au moins un producteur. */
  guaranteeProducer?: boolean
  /**
   * Offres de parcelles de la caravane : une chance par emplacement (1 = toujours). `neutralFirst` :
   * le premier emplacement ne propose qu'une parcelle sans bonus. `noNeutral` : retire les
   * parcelles sans bonus ajoutées le 07/12 (P19–P22).
   */
  plotOffers?: { chances: number[]; neutralFirst?: boolean; noNeutral?: boolean }
  opponents: OpponentMode
}

const byId = new Map(buildings.map((b) => [b.id, b]))
/** Ajoute des bâtiments hors tableur (recettes du laboratoire). */
export function addBuildings(defs: readonly RunCatalog['buildings'][number][]): void {
  for (const d of defs) byId.set(d.id, d as unknown as (typeof buildings)[number])
  ;(catalog as { buildings: RunCatalog['buildings'] }).buildings = [...catalog.buildings, ...defs]
}
export const def = (id: string) => {
  const d = byId.get(id)
  if (!d) throw new Error(id)
  return d
}
const meta = {
  unlockedBuildings: buildings.map((b) => b.id),
  unlockedFactions: [...PLAYABLE_FACTIONS],
  levels: {},
  bonuses: {},
}
export const catalog = { buildings, plots, relics } as unknown as RunCatalog
export const ctx: RunContext = { catalog, meta, rules: RUN_RULES }

/** Branche une réserve d'adversaires prêts (mode `pool`). */
export function setOpponentPool(pool: readonly OpponentBoard[]): void {
  ;(catalog as { opponents?: readonly OpponentBoard[] }).opponents = pool
}
const RARITY_VALUE = { common: 1, rare: 1.4, epic: 1.8, legendary: 2.2 } as const
const BASE_REGEN = { food: 0.5, gold: 0, wood: 0, stone: 0 } as const
type Res = keyof typeof BASE_REGEN
const key = (c: Cell) => `${c.x},${c.y}`
const neighbours = (c: Cell) => [
  { x: c.x + 1, y: c.y },
  { x: c.x - 1, y: c.y },
  { x: c.x, y: c.y + 1 },
  { x: c.x, y: c.y - 1 },
]

/** Bilan par seconde : production (avec régénération de base) moins consommation des Actifs. */
function balance(ids: readonly string[]): Record<Res, number> {
  const out: Record<Res, number> = { ...BASE_REGEN }
  for (const id of ids) {
    const d = def(id)
    for (const p of d.production) out[p.resource as Res] += p.perSecond
    if (d.trigger === 'active' && d.cooldown) {
      for (const c of d.costs) out[c.resource as Res] -= c.amount / d.cooldown
    }
  }
  return out
}

// ── Joueur automatique ──────────────────────────────────────────────────────────────────────

export function offerScore(state: RunState, id: string): number {
  const d = def(id)
  let s = RARITY_VALUE[d.rarity as keyof typeof RARITY_VALUE] * 10
  if (d.faction !== 'neutral') s += 2
  if ([...state.buildings, ...state.reserve].some((b) => b.buildingId === id)) s += 6
  const bal = balance(state.buildings.map((b) => b.buildingId))
  // Sans attaquant, aucun combat ne se gagne : un joueur en cherche un d'abord.
  if (d.damageMax && !state.buildings.some((b) => def(b.buildingId).damageMax)) s += 12
  for (const p of d.production) if (bal[p.resource as Res] < 0.1) s += 8
  if (d.trigger === 'active' && d.cooldown) {
    for (const c of d.costs) if (bal[c.resource as Res] - c.amount / d.cooldown < -0.2) s -= 6
  }
  return s
}

export function bestSpot(state: RunState, id: string): { origin: Cell; rotation: Rotation } | null {
  const used = new Set(state.buildings.flatMap((b) => buildingCells(ctx, b)).map(key))
  let best: { origin: Cell; rotation: Rotation } | null = null
  let bestScore = -1
  for (let y = 0; y < BOARD_HEIGHT; y++) {
    for (let x = 0; x < BOARD_WIDTH; x++) {
      for (const rotation of [0, 1] as Rotation[]) {
        const origin = { x, y }
        if (canPlace(state, ctx, id, origin, rotation) !== null) continue
        const cells = footprint(def(id).shape, origin, rotation)
        const own = new Set(cells.map(key))
        const score = cells
          .flatMap(neighbours)
          .filter((n) => !own.has(key(n)) && used.has(key(n))).length
        if (score > bestScore) {
          bestScore = score
          best = { origin, rotation }
        }
      }
    }
  }
  return best
}

export function plotSpot(
  state: RunState,
  plotId: string,
): { origin: Cell; rotation: Rotation } | null {
  const cells = plotCells(state, ctx)
  const shape = catalog.plots.find((p) => p.id === plotId)?.shape
  if (!shape) return null
  for (let y = 0; y < BOARD_HEIGHT; y++) {
    for (let x = 0; x < BOARD_WIDTH; x++) {
      for (const rotation of [0, 1] as Rotation[]) {
        const origin = { x, y }
        if (canPlacePlot(state, ctx, plotId, origin, rotation) !== null) continue
        const touches = footprint(shape, origin, rotation)
          .flatMap(neighbours)
          .some((n) => cells.has(key(n)))
        if (touches) return { origin, rotation }
      }
    }
  }
  return null
}

/** Remplace une offre par un producteur si la caravane n'en contient aucun. */
function guarantee(state: RunState): RunState {
  const offers = state.shop
  if (offers.some((o) => o.kind === 'building' && !o.sold && def(o.id).production.length > 0)) {
    return state
  }
  const index = offers.findIndex((o) => o.kind === 'building' && !o.sold && !o.pinned)
  if (index < 0) return state
  const pool = catalog.buildings.filter(
    (b) => (b.faction === 'neutral' || b.faction === state.faction) && b.trigger === 'production',
  )
  const rng = new Rng(deriveSeed(state.seed, state.round, 'guarantee', state.shopRolls))
  const weights = rarityWeights(RUN_RULES, {
    round: state.round,
    lucky: false,
    earlyLegendaries: false,
  })
  const b = pickByRarity(rng, pool, weights)
  if (!b) return state
  const shop = offers.map((o, i) =>
    i === index
      ? { kind: 'building' as const, id: b.id, price: b.price, pinned: false, sold: false }
      : o,
  )
  return { ...state, shop }
}

export const NEUTRAL_PLOTS = new Set(['P01', 'P19', 'P20', 'P21', 'P22'])
const NEW_NEUTRAL_PLOTS = new Set(['P19', 'P20', 'P21', 'P22'])
/** Compteurs globaux des mesures de place (remis à zéro par `evaluate`). */
export const space = { phases: 0, blocked: 0, plotSeals: 0, cellsAt6: 0, runsAt6: 0 }

/** Remplace les parcelles de la caravane selon `plotOffers` (les parcelles épinglées restent). */
function rollPlots(state: RunState, spec: NonNullable<Config['plotOffers']>): RunState {
  const keep = state.shop.filter((o) => o.kind !== 'plot' || (o.pinned && !o.sold))
  const rng = new Rng(deriveSeed(state.seed, state.round, 'plots', state.shopRolls))
  const weights = rarityWeights(RUN_RULES, {
    round: state.round,
    lucky: false,
    earlyLegendaries: false,
  })
  let pool = plotPool(catalog, state.faction)
  if (spec.noNeutral) pool = pool.filter((p) => !NEW_NEUTRAL_PLOTS.has(p.id))
  const offers = [...keep]
  spec.chances.forEach((chance, i) => {
    if (!rng.chance(chance)) return
    const from = spec.neutralFirst && i === 0 ? pool.filter((p) => NEUTRAL_PLOTS.has(p.id)) : pool
    const plot = pickByRarity(rng, from, weights)
    if (plot)
      offers.push({ kind: 'plot', id: plot.id, price: plot.price, pinned: false, sold: false })
  })
  return { ...state, shop: offers }
}

export function shopPhase(state: RunState, config: Config): RunState {
  const fix = (s: RunState) => {
    const g = config.guaranteeProducer ? guarantee(s) : s
    return config.plotOffers ? rollPlots(g, config.plotOffers) : g
  }
  let blocked = false
  space.phases++
  let s = fix(state)
  let rerolls = 0
  const skipped = new Set<number>()
  for (let step = 0; step < 40; step++) {
    const options = s.shop
      .map((o, i) => ({ o, i }))
      .filter(
        ({ o, i }) => o.kind === 'building' && !o.sold && o.price <= s.seals && !skipped.has(i),
      )
      .sort((a, b) => offerScore(s, b.o.id) - offerScore(s, a.o.id))
    let bought = false
    for (const { o, i } of options) {
      const twin = [...s.buildings, ...s.reserve].find(
        (b) => b.buildingId === o.id && b.level < RUN_RULES.maxLevel,
      )
      if (twin) {
        const r = buy(s, ctx, i, { to: 'merge', targetUid: twin.uid })
        if (r.ok) {
          s = r.state
          bought = true
          break
        }
      }
      let spot = bestSpot(s, o.id)
      if (!spot) {
        const plotIndex = s.shop.findIndex(
          (p) => p.kind === 'plot' && !p.sold && p.price + o.price <= s.seals,
        )
        const plot = plotIndex >= 0 ? s.shop[plotIndex] : undefined
        const where = plot ? plotSpot(s, plot.id) : null
        if (plot && where) {
          const r = buy(s, ctx, plotIndex, { to: 'board', ...where })
          if (r.ok) {
            space.plotSeals += plot.price
            s = r.state
            spot = bestSpot(s, o.id)
          }
        }
      }
      if (!spot) {
        blocked = true
        skipped.add(i)
        continue
      }
      const r = buy(s, ctx, i, { to: 'board', ...spot })
      if (r.ok) {
        s = r.state
        bought = true
        break
      }
      skipped.add(i)
    }
    if (bought) continue
    if (rerolls < 2 && s.seals >= rerollCost(RUN_RULES, s.rerolls, s.relics) + 3) {
      const r = reroll(s, ctx)
      if (!r.ok) break
      s = fix(r.state)
      skipped.clear()
      rerolls++
      continue
    }
    break
  }
  if (blocked) space.blocked++
  return s
}

export function startState(seed: number, faction: PlayableFaction, config: Config): RunState {
  let s = createRun({ seed, faction }, ctx)
  for (const [n, plotId] of (config.extraPlots ?? []).entries()) {
    const where = plotSpot(s, plotId)
    if (where) s = { ...s, plots: [...s.plots, { uid: `P-free-${n}`, plotId, ...where }] }
  }
  let uid = s.nextUid
  for (const id of config.starters ?? []) {
    const spot = bestSpot(s, id)
    if (spot) {
      s = {
        ...s,
        buildings: [...s.buildings, { uid: `S-${uid++}`, buildingId: id, level: 1, ...spot }],
      }
    }
  }
  return { ...s, nextUid: uid }
}

// ── Adversaires ─────────────────────────────────────────────────────────────────────────────

const NAMES = ['Val-Doré', 'Hautepierre', 'Brumecombe', 'Fontclaire', 'Clairbois', 'Pierrefeu']
const START_AREA = { x: 3, y: 2, w: 3, h: 2 }
/** Prix d'une extension 2×2, comme une parcelle commune. */
const EXPANSION_COST = 2

/**
 * Variante de `generateOpponent` soumise aux mêmes contraintes que le joueur : départ sur 3×2,
 * extension 2×2 payée en Sceaux quand la place manque. Avec `eco`, le générateur remplace
 * souvent un bâtiment qu'il ne pourrait pas alimenter par un producteur de la ressource.
 */
function generateConstrained(seed: number, round: number, elite: boolean, eco: boolean): Opponent {
  const rng = new Rng(deriveSeed(seed, 'opponent-v2', round))
  const faction = PLAYABLE_FACTIONS[rng.int(0, PLAYABLE_FACTIONS.length - 1)] ?? 'crown'
  const name = NAMES[rng.int(0, NAMES.length - 1)] ?? 'Val-Doré'
  const pool = catalog.buildings.filter((b) => b.faction === 'neutral' || b.faction === faction)
  const weights = rarityWeights(RUN_RULES, { round, lucky: elite, earlyLegendaries: false })
  const allowed = new Set<string>()
  for (let y = 0; y < START_AREA.h; y++) {
    for (let x = 0; x < START_AREA.w; x++)
      allowed.add(key({ x: START_AREA.x + x, y: START_AREA.y + y }))
  }
  let budget = opponentBudget(RUN_RULES, round, elite)
  const placements: Placement[] = []
  let uid = 0
  const taken = () =>
    new Set(
      placements.flatMap((p) => footprint(def(p.buildingId).shape, p.origin, p.rotation)).map(key),
    )
  const spotFor = (id: string) => {
    const used = taken()
    const spots: { origin: Cell; rotation: Rotation }[] = []
    for (const c of allowed) {
      const [x = 0, y = 0] = c.split(',').map(Number)
      for (const rotation of [0, 1, 2, 3] as Rotation[]) {
        const cells = footprint(def(id).shape, { x, y }, rotation)
        if (cells.every((k) => allowed.has(key(k)) && !used.has(key(k))))
          spots.push({ origin: { x, y }, rotation })
      }
    }
    return spots.length ? spots[rng.int(0, spots.length - 1)] : undefined
  }
  const expand = () => {
    const options: Cell[] = []
    for (let y = 0; y < BOARD_HEIGHT - 1; y++) {
      for (let x = 0; x < BOARD_WIDTH - 1; x++) {
        const block = [
          { x, y },
          { x: x + 1, y },
          { x, y: y + 1 },
          { x: x + 1, y: y + 1 },
        ]
        const fresh = block.filter((c) => !allowed.has(key(c)))
        const touches = block.flatMap(neighbours).some((n) => allowed.has(key(n)))
        if (fresh.length === 4 && touches) options.push({ x, y })
      }
    }
    const o = options.length ? options[rng.int(0, options.length - 1)] : undefined
    if (!o) return false
    for (const c of [
      o,
      { x: o.x + 1, y: o.y },
      { x: o.x, y: o.y + 1 },
      { x: o.x + 1, y: o.y + 1 },
    ]) {
      allowed.add(key(c))
    }
    return true
  }
  for (let tries = 0; tries < 80 && budget > 0; tries++) {
    let b = pickByRarity(rng, pool, weights)
    if (!b) continue
    if (eco && b.trigger === 'active' && b.cooldown) {
      const bal = balance(placements.map((p) => p.buildingId))
      const short = b.costs.find(
        (c) => bal[c.resource as Res] - c.amount / (b?.cooldown ?? 1) < -0.3,
      )
      if (short && rng.chance(0.7)) {
        const producers = pool.filter((p) =>
          p.production.some((r) => r.resource === short.resource),
        )
        b = pickByRarity(rng, producers, weights) ?? b
      }
    }
    if (b.price > budget) continue
    const twin = placements.find(
      (p) => p.buildingId === b?.id && (p.level ?? 1) < RUN_RULES.maxLevel,
    )
    if (twin) {
      twin.level = (twin.level ?? 1) + 1
      budget -= b.price
      continue
    }
    let spot = spotFor(b.id)
    if (!spot && budget >= b.price + EXPANSION_COST && expand()) {
      budget -= EXPANSION_COST
      spot = spotFor(b.id)
    }
    if (!spot) continue
    placements.push({ uid: `B-${++uid}`, buildingId: b.id, level: 1, ...spot })
    budget -= b.price
  }
  return { name, faction, elite, placements }
}

/** Royaumes enregistrés après la boutique, par manche, dans des runs du joueur automatique. */
let ghosts = new Map<number, Opponent[]>()
/** Les ghosts sont joués avec les mêmes règles de départ que le joueur, contre le générateur actuel. */
function buildGhosts(runs: number, base: Config): void {
  ghosts = new Map()
  const config: Config = { ...base, opponents: 'generated' }
  for (const faction of PLAYABLE_FACTIONS) {
    for (let i = 0; i < runs; i++) {
      let s = startState(50_000 + i, faction, config)
      while (s.phase !== 'over') {
        if (s.phase === 'reward') {
          const r = chooseRelic(s, ctx, s.relicChoices[0] ?? null)
          if (!r.ok) break
          s = r.state
          continue
        }
        s = shopPhase(s, config)
        const list = ghosts.get(s.round) ?? []
        list.push({
          name: 'Ghost',
          faction,
          elite: false,
          placements: s.buildings.map((b) => ({
            uid: b.uid,
            buildingId: b.buildingId,
            origin: b.origin,
            rotation: b.rotation,
            level: b.level,
          })),
        })
        ghosts.set(s.round, list)
        s = fight(s, ctx, def).state
      }
    }
  }
}

function opponentOf(state: RunState, mode: OpponentMode): Opponent {
  const elite = state.round % RUN_RULES.eliteEvery === 0
  switch (mode) {
    case 'generated':
      return generateOpponent(catalog, RUN_RULES, state.seed, state.round, elite)
    case 'paidPlots':
      return generateConstrained(state.seed, state.round, elite, false)
    case 'paidPlotsEco':
      return generateConstrained(state.seed, state.round, elite, true)
    case 'pool':
      return opponentFor(state, ctx)
    case 'ghosts': {
      // Élite : un royaume de la manche suivante.
      let round = state.round + (elite ? 1 : 0)
      while (round > 1 && !ghosts.get(round)?.length) round--
      const pool = ghosts.get(round) ?? []
      const rng = new Rng(deriveSeed(state.seed, 'ghost', state.round))
      const g = pool[rng.int(0, pool.length - 1)]
      if (!g) return generateOpponent(catalog, RUN_RULES, state.seed, state.round, elite)
      return { ...g, elite }
    }
  }
}

// ── Mesures ─────────────────────────────────────────────────────────────────────────────────

interface Stats {
  wins: number
  victories: number
  earlyLosses: number
  triggers: number
  starved: number
  rounds: number
  runs: number
  byRound: { lost: number; played: number }[]
}
const emptyStats = (): Stats => ({
  wins: 0,
  victories: 0,
  earlyLosses: 0,
  triggers: 0,
  starved: 0,
  rounds: 0,
  runs: 0,
  byRound: Array.from({ length: 16 }, () => ({ lost: 0, played: 0 })),
})

function playRun(seed: number, faction: PlayableFaction, config: Config, st: Stats): void {
  let s = startState(seed, faction, config)
  while (s.phase !== 'over') {
    if (s.phase === 'reward') {
      const r = chooseRelic(s, ctx, s.relicChoices[0] ?? null)
      if (!r.ok) break
      s = r.state
      continue
    }
    s = shopPhase(s, config)
    const round = s.round
    if (round === 6) {
      space.cellsAt6 += plotCells(s, ctx).size
      space.runsAt6++
    }
    const result = fight(s, ctx, def, undefined, opponentOf(s, config.opponents))
    for (const e of result.combat.events) {
      if (e.type === 'trigger' && e.side === 'A') st.triggers++
      if (e.type === 'skipped' && e.side === 'A') {
        st.triggers++
        st.starved++
      }
    }
    const slot = st.byRound[Math.min(round, 15)]
    if (slot) {
      slot.played++
      if (result.lifeLost) slot.lost++
    }
    if (round <= 3 && result.lifeLost) st.earlyLosses++
    st.rounds++
    s = result.state
  }
  st.runs++
  st.wins += s.wins
  if (s.outcome === 'victory') st.victories++
}

const pct = (a: number, b: number) => `${((100 * a) / Math.max(1, b)).toFixed(0)} %`
function evaluate(config: Config): Stats {
  setOpponentPool(config.opponents === 'pool' ? opponents : [])
  Object.assign(space, { phases: 0, blocked: 0, plotSeals: 0, cellsAt6: 0, runsAt6: 0 })
  if (config.opponents === 'ghosts') buildGhosts(RUNS, config)
  const st = emptyStats()
  for (const faction of PLAYABLE_FACTIONS) {
    for (let i = 0; i < RUNS; i++) playRun(10_000 + i, faction, config, st)
  }
  process.stderr.write(`${config.name} : fait\n`)
  return st
}
const row = (label: string, st: Stats) =>
  [
    label,
    (st.wins / st.runs).toFixed(2),
    pct(st.victories, st.runs),
    (st.earlyLosses / st.runs).toFixed(2),
    pct(st.starved, st.triggers),
    st.byRound
      .slice(1, 9)
      .map((r) => pct(r.lost, r.played))
      .join(' '),
  ].join('\t')
const HEADER = [
  'réglage',
  'victoires/run',
  'runs gagnées',
  'défaites manches 1-3',
  'famine',
  'défaites par manche (1→8)',
].join('\t')

const isMain = import.meta.url === pathToFileURL(process.argv[1] ?? '').href
if (isMain) main()

function main(): void {
  const exp = argStr('exp', 'starts')
  const opp = argStr('opp', 'generated') as OpponentMode

  console.log(HEADER)
  if (exp === 'plots') {
    console.log(
      '(colonnes en plus : manches bloquées faute de place, Sceaux en parcelles par run, cases à la manche 6)',
    )
    const PLOTS: [string, NonNullable<Config['plotOffers']>][] = [
      ['1 parcelle, sans les neutres P19–P22 (avant)', { chances: [1], noNeutral: true }],
      ['1 parcelle (actuel)', { chances: [1] }],
      ['0 ou 1 (60 %)', { chances: [0.6] }],
      ['0 à 2 (50 % chacune)', { chances: [0.5, 0.5] }],
      ['0 à 3 (35 % chacune)', { chances: [0.35, 0.35, 0.35] }],
      ['2 parcelles', { chances: [1, 1] }],
      ['1 neutre + 50 % d’une autre', { chances: [1, 0.5], neutralFirst: true }],
      ['0 à 2, la première neutre (60 % / 40 %)', { chances: [0.6, 0.4], neutralFirst: true }],
    ]
    for (const [name, plotOffers] of PLOTS) {
      const st = evaluate({ name, plotOffers, opponents: opp })
      console.log(
        [
          row(name, st),
          pct(space.blocked, space.phases),
          (space.plotSeals / st.runs).toFixed(1),
          (space.cellsAt6 / Math.max(1, space.runsAt6)).toFixed(1),
        ].join('\t'),
      )
    }
  } else if (exp === 'plotEffects') {
    // Effets des parcelles (onglet Terrains) : la même run avec et sans eux, des deux côtés.
    console.log(row('avec les effets de parcelle', evaluate({ name: 'avec', opponents: opp })))
    const saved = { ...PLOTS }
    for (const id of Object.keys(PLOTS)) delete (PLOTS as Record<string, unknown>)[id]
    console.log(row('sans effet de parcelle', evaluate({ name: 'sans', opponents: opp })))
    Object.assign(PLOTS, saved)
  } else if (exp === 'opponents') {
    for (const mode of Object.keys(OPPONENT_LABELS) as OpponentMode[]) {
      console.log(row(OPPONENT_LABELS[mode], evaluate({ name: mode, opponents: mode })))
    }
  } else {
    const CELLS: [string, string[]][] = [
      ['6 cases', []],
      ['8 cases', ['P04']],
      ['9 cases', ['P02']],
      ['10 cases', ['P01']],
      ['12 cases', ['P10']],
    ]
    const STARTERS: [string, string[]][] = [
      ['rien', []],
      ['Ferme', ['B01']],
      ['Lumber Camp', ['B71']],
      ['Ferme + Lumber Camp', ['B01', 'B71']],
    ]
    // Référence d'avant G-16 : Village Square 3×2 vide ; les réglages ajoutent cases et bâtiments.
    ctx.rules = { ...RUN_RULES, startingBuildings: [] }
    ;(catalog as { plots: unknown }).plots = plots.map((p) =>
      p.id === 'P00' ? { ...p, shape: '3x2', cells: 6 } : p,
    )
    for (const [cells, extraPlots] of CELLS) {
      for (const [label, starters] of STARTERS) {
        const name = `${cells}, ${label}`
        console.log(row(name, evaluate({ name, extraPlots, starters, opponents: opp })))
      }
    }
  }
}
