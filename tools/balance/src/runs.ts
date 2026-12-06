/**
 * Simulation de runs complètes par un joueur automatique, pour comparer des réglages de départ.
 *
 *   pnpm --filter @kingsplot/balance runs [--runs 100]
 *
 * Le joueur automatique achète ce qu'il peut payer en préférant la rareté, les doublons à
 * fusionner, la faction et les producteurs des ressources qui lui manquent ; il place chaque
 * bâtiment au contact des autres, achète une parcelle quand il manque de place et relance la
 * caravane deux fois au plus par manche. Les adversaires sont ceux du jeu (mêmes graines pour
 * tous les réglages), le contenu est entièrement débloqué.
 *
 * Mesures : victoires par run, runs gagnées (10 victoires), défaites des 3 premières manches et
 * part des déclenchements sautés faute de ressources (« famine »).
 */
import { buildings, plots, relics } from '@kingsplot/data'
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
  PLAYABLE_FACTIONS,
  type PlayableFaction,
  pickByRarity,
  plotCells,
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

const arg = (name: string, def: number) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? Number(process.argv[i + 1]) : def
}
const RUNS = arg('runs', 100)

interface Config {
  name: string
  /** Forme de la parcelle de départ (Village Square), 3x2 par défaut. */
  startShape?: '3x2' | '3x3'
  /** Bâtiments posés gratuitement sur la parcelle de départ. */
  starters?: string[]
  /** Chaque caravane contient au moins un producteur. */
  guaranteeProducer?: boolean
  /** Bâtiments offerts selon la faction (remplace `starters`). */
  startersByFaction?: Record<PlayableFaction, string[]>
}

/** Ferme + producteur de la ressource principale de la faction. */
const FACTION_STARTERS: Record<PlayableFaction, string[]> = {
  crown: ['B01', 'B05'],
  dwarves: ['B01', 'B86'],
  elves: ['B01', 'B71'],
  necropolis: ['B01', 'B90'],
}

const CONFIGS: Config[] = [
  { name: 'Actuel (6 cases)' },
  { name: '9 cases de départ', startShape: '3x3' },
  { name: 'Ferme + Lumber Camp offerts', starters: ['B01', 'B71'] },
  { name: 'Un producteur par caravane', guaranteeProducer: true },
  { name: '9 cases + un producteur', startShape: '3x3', guaranteeProducer: true },
  {
    name: '9 cases + Ferme et Lumber Camp',
    startShape: '3x3',
    starters: ['B01', 'B71'],
  },
  { name: 'Ferme + producteur de faction', startersByFaction: FACTION_STARTERS },
  {
    name: '9 cases + Ferme et producteur de faction',
    startShape: '3x3',
    startersByFaction: FACTION_STARTERS,
  },
]
const onlyConfig = (() => {
  const i = process.argv.indexOf('--config')
  return i > 0 ? Number(process.argv[i + 1]) : null
})()

const byId = new Map(buildings.map((b) => [b.id, b]))
const def = (id: string) => {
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
const RARITY_VALUE = { common: 1, rare: 1.4, epic: 1.8, legendary: 2.2 } as const
const BASE_REGEN = { food: 0.5, gold: 0, wood: 0, stone: 0 } as const
type Res = keyof typeof BASE_REGEN

function contextFor(config: Config): RunContext {
  const catalog = {
    buildings,
    plots: plots.map((p) =>
      p.id === 'P00' && config.startShape ? { ...p, shape: config.startShape } : p,
    ),
    relics,
  } as unknown as RunCatalog
  return { catalog, meta, rules: RUN_RULES }
}

/** Bilan par seconde : production (avec régénération de base) moins consommation des Actifs. */
function balance(state: RunState): Record<Res, number> {
  const out: Record<Res, number> = { ...BASE_REGEN }
  for (const b of state.buildings) {
    const d = def(b.buildingId)
    for (const p of d.production) out[p.resource as Res] += p.perSecond
    if (d.trigger === 'active' && d.cooldown) {
      for (const c of d.costs) out[c.resource as Res] -= c.amount / d.cooldown
    }
  }
  return out
}

function offerScore(state: RunState, id: string): number {
  const d = def(id)
  let s = RARITY_VALUE[d.rarity as keyof typeof RARITY_VALUE] * 10
  if (d.faction !== 'neutral') s += 2
  const owned = [...state.buildings, ...state.reserve].some((b) => b.buildingId === id)
  if (owned) s += 6
  const bal = balance(state)
  for (const p of d.production) if (bal[p.resource as Res] < 0.1) s += 8
  if (d.trigger === 'active' && d.cooldown) {
    for (const c of d.costs) if (bal[c.resource as Res] - c.amount / d.cooldown < -0.2) s -= 6
  }
  return s
}

const key = (c: Cell) => `${c.x},${c.y}`
const neighbours = (c: Cell) => [
  { x: c.x + 1, y: c.y },
  { x: c.x - 1, y: c.y },
  { x: c.x, y: c.y + 1 },
  { x: c.x, y: c.y - 1 },
]

function bestSpot(
  state: RunState,
  ctx: RunContext,
  id: string,
): { origin: Cell; rotation: Rotation } | null {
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

function plotSpot(
  state: RunState,
  ctx: RunContext,
  plotId: string,
): { origin: Cell; rotation: Rotation } | null {
  const cells = plotCells(state, ctx)
  const shape = ctx.catalog.plots.find((p) => p.id === plotId)?.shape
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
function guarantee(state: RunState, ctx: RunContext): RunState {
  const isProducer = (id: string) => def(id).production.length > 0
  const offers = state.shop
  if (offers.some((o) => o.kind === 'building' && !o.sold && isProducer(o.id))) return state
  const index = offers.findIndex((o) => o.kind === 'building' && !o.sold && !o.pinned)
  if (index < 0) return state
  const pool = ctx.catalog.buildings.filter(
    (b) =>
      (b.faction === 'neutral' || b.faction === state.faction) &&
      b.production.length > 0 &&
      b.trigger === 'production',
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

function shopPhase(state: RunState, ctx: RunContext, config: Config): RunState {
  const fix = (s: RunState) => (config.guaranteeProducer ? guarantee(s, ctx) : s)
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
      // Fusion d'abord.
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
      let spot = bestSpot(s, ctx, o.id)
      if (!spot) {
        // Plus de place : une parcelle si on peut payer les deux.
        const plotIndex = s.shop.findIndex(
          (p) => p.kind === 'plot' && !p.sold && p.price + o.price <= s.seals,
        )
        const plot = plotIndex >= 0 ? s.shop[plotIndex] : undefined
        const where = plot ? plotSpot(s, ctx, plot.id) : null
        if (plot && where) {
          const r = buy(s, ctx, plotIndex, { to: 'board', ...where })
          if (r.ok) {
            s = r.state
            spot = bestSpot(s, ctx, o.id)
          }
        }
      }
      if (!spot) {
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
  return s
}

interface Stats {
  wins: number
  victories: number
  earlyLosses: number
  triggers: number
  starved: number
  rounds: number
  runs: number
  boughtProducers: number
}

function playRun(seed: number, faction: PlayableFaction, config: Config, stats: Stats): void {
  const ctx = contextFor(config)
  let s = createRun({ seed, faction }, ctx)
  const starters = config.startersByFaction?.[faction] ?? config.starters
  if (starters) {
    let uid = s.nextUid
    for (const id of starters) {
      const spot = bestSpot(s, ctx, id)
      if (!spot) continue
      s = {
        ...s,
        buildings: [...s.buildings, { uid: `S-${uid++}`, buildingId: id, level: 1, ...spot }],
      }
    }
    s = { ...s, nextUid: uid }
  }
  while (s.phase !== 'over') {
    if (s.phase === 'reward') {
      const r = chooseRelic(s, ctx, s.relicChoices[0] ?? null)
      if (!r.ok) break
      s = r.state
      continue
    }
    s = shopPhase(s, ctx, config)
    const round = s.round
    const result = fight(s, ctx, def)
    for (const e of result.combat.events) {
      if (e.type === 'trigger' && e.side === 'A') stats.triggers++
      if (e.type === 'skipped' && e.side === 'A') {
        stats.triggers++
        stats.starved++
      }
    }
    if (round <= 3 && result.lifeLost) stats.earlyLosses++
    stats.rounds++
    s = result.state
  }
  stats.runs++
  stats.wins += s.wins
  stats.boughtProducers += s.buildings.filter((b) => def(b.buildingId).production.length > 0).length
  if (s.outcome === 'victory') stats.victories++
}

const pct = (a: number, b: number) => `${((100 * a) / Math.max(1, b)).toFixed(1)} %`
console.log(
  [
    'réglage',
    'faction',
    'victoires/run',
    'runs gagnées',
    'défaites manches 1-3 /run',
    'famine',
    'manches/run',
    'producteurs en fin de run',
  ].join('\t'),
)
for (const [n, config] of CONFIGS.entries()) {
  if (onlyConfig !== null && n < onlyConfig) continue
  const total: Stats = {
    wins: 0,
    victories: 0,
    earlyLosses: 0,
    triggers: 0,
    starved: 0,
    rounds: 0,
    runs: 0,
    boughtProducers: 0,
  }
  for (const faction of PLAYABLE_FACTIONS) {
    const st: Stats = {
      ...total,
      wins: 0,
      victories: 0,
      earlyLosses: 0,
      triggers: 0,
      starved: 0,
      rounds: 0,
      runs: 0,
      boughtProducers: 0,
    }
    for (let i = 0; i < RUNS; i++) playRun(10_000 + i, faction, config, st)
    for (const k of Object.keys(total) as (keyof Stats)[]) total[k] += st[k]
    console.log(
      [
        config.name,
        faction,
        (st.wins / st.runs).toFixed(2),
        pct(st.victories, st.runs),
        (st.earlyLosses / st.runs).toFixed(2),
        pct(st.starved, st.triggers),
        (st.rounds / st.runs).toFixed(1),
        (st.boughtProducers / st.runs).toFixed(1),
      ].join('\t'),
    )
  }
  console.log(
    [
      config.name,
      'TOUTES',
      (total.wins / total.runs).toFixed(2),
      pct(total.victories, total.runs),
      (total.earlyLosses / total.runs).toFixed(2),
      pct(total.starved, total.triggers),
      (total.rounds / total.runs).toFixed(1),
      (total.boughtProducers / total.runs).toFixed(1),
    ].join('\t'),
  )
  process.stderr.write(`${config.name} : fait\n`)
}
