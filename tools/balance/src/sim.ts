/**
 * Simulateur d'équilibrage : des milliers de runs, puis un rapport en français.
 *
 *   pnpm balance:sim                    # 2 000 runs par joueur, écrit tools/balance/RAPPORT.md
 *   pnpm balance:sim -- --runs 500      # plus rapide, plus de bruit
 *   pnpm balance:sim -- --check         # anomalies plantées exprès : le simulateur doit les voir
 *
 * Trois questions, trois mesures :
 * 1. Bâtiments trop forts : retrait du bâtiment dans de vrais royaumes (mêmes adversaires, mêmes
 *    graines), comparé à ce que rapporte d'habitude le même nombre de Sceaux ; et essai au hasard
 *    au niveau de la run (chaque run a quelques bâtiments « favoris » achetés dès que possible).
 * 2. Synergies inutiles : même combat avec et sans la partie conditionnelle de l'effet, dans les
 *    royaumes joués, puis dans un montage construit exprès pour elle. Le montage évite d'accuser
 *    une synergie que le joueur automatique joue mal.
 * 3. Pics de difficulté : les runs vont toutes jusqu'à la manche 14 (vies illimitées), ce qui
 *    évite de ne regarder que les survivants ; la vraie fin (5 vies, 10 victoires) est recalculée.
 */
import { fork } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { availableParallelism, setPriority } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildings, events, opponents } from '@kingsplot/data'
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  buildingPool,
  chooseRelic,
  computeKingdom,
  createRun,
  DEFAULT_RULES,
  deriveSeed,
  EFFECTS,
  type Effect,
  type EffectLibrary,
  type Faction,
  fight,
  type GlobalEffect,
  type KingdomPlot,
  kingdomHp,
  PLAYABLE_FACTIONS,
  PLOTS,
  type Placement,
  type PlayableFaction,
  playerKingdom,
  Rng,
  RUN_RULES,
  type RunContext,
  type Selector,
  simulateCombat,
} from '@kingsplot/engine'
import {
  bestPose,
  kingdomScore,
  type Player,
  playEvent,
  playReward,
  playShop,
  rearranged,
  tidy,
} from './bot.js'
import { ctx, def, setOpponentPool, shopPhase } from './runs.js'

const argNum = (name: string, value: number) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? Number(process.argv[i + 1]) : value
}
const CHECK = process.argv.includes('--check')
const RUNS = argNum('runs', CHECK ? 600 : 2000)
const JOBS = argNum('jobs', Math.max(1, Math.floor(availableParallelism() * 0.6)))
const LAST_ROUND = 14
/** Bâtiments favoris par run : de la faction (petite réserve) et neutres. */
const FAVOURITES = { faction: 3, neutral: 5 }
/** Vies données au départ pour jouer toutes les manches ; la vraie run en a `RUN_RULES.lives`. */
const ENDLESS = 1000

type Bot = 'simple' | 'average' | 'attentive' | 'beginner'
const BOT_LABEL: Record<Bot, string> = {
  simple: 'Joueur simple',
  average: 'Achats simples, bien placés',
  attentive: 'Joueur attentif',
  beginner: 'Achats simples, bien placés, contenu de départ (Couronne)',
}

interface Kingdom {
  round: number
  run: number
  faction: PlayableFaction
  placements: Placement[]
  effects: GlobalEffect[]
  plots: KingdomPlot[]
}
interface RoundLog {
  lost: boolean
  won: boolean
  seconds: number
  timeout: boolean
  /** Vies qu'aurait une vraie run après ce combat. */
  lives: number
}
interface RunLog {
  bot: Bot
  faction: PlayableFaction
  favourites: string[]
  rounds: RoundLog[]
  kingdoms: Kingdom[]
}

// ── Anomalies plantées (--check) ────────────────────────────────────────────────────────────

const PLANTED = { strong: 'B11', useless: 'B12', round: 7 }
function plant(): void {
  const strong = def(PLANTED.strong) as { damageMin: number | null; damageMax: number | null }
  strong.damageMin = (strong.damageMin ?? 0) * 2.5
  strong.damageMax = (strong.damageMax ?? 0) * 2.5
  ;(EFFECTS as Record<string, readonly Effect[]>)[PLANTED.useless] = [
    {
      kind: 'aura',
      target: { area: 'adjacent', tag: 'military' },
      mod: { stat: 'damageFlat', value: 0.01 },
    },
  ]
}
function opponentPool() {
  if (!CHECK) return opponents
  const later = opponents.filter((o) => o.round === PLANTED.round + 4)
  return [
    ...opponents.filter((o) => o.round !== PLANTED.round),
    ...later.map((o) => ({ ...o, round: PLANTED.round })),
  ]
}

// ── Runs ────────────────────────────────────────────────────────────────────────────────────

function setup(): void {
  if (CHECK) plant()
  setOpponentPool(opponentPool())
  ctx.rules = { ...RUN_RULES, lives: ENDLESS, winsToWin: ENDLESS }
  ;(ctx.catalog as { events?: unknown }).events = events
}

const FULL_META = ctx.meta
function playRun(bot: Bot, index: number): RunLog {
  const faction: PlayableFaction =
    bot === 'beginner' ? 'crown' : (PLAYABLE_FACTIONS[index % PLAYABLE_FACTIONS.length] ?? 'crown')
  const seed = deriveSeed('sim', index)
  // Le joueur simple (runs.ts) lit le contexte partagé : la méta s'y change pour chaque run.
  ctx.meta =
    bot === 'beginner'
      ? { ...FULL_META, unlockedBuildings: [], unlockedFactions: ['crown'] }
      : FULL_META
  const runCtx: RunContext = ctx
  const rng = new Rng(deriveSeed(seed, 'favourites'))
  const favourites = new Set<string>()
  if (bot === 'attentive') {
    const pool = buildingPool(runCtx.catalog, faction, runCtx.meta)
    for (const [mine, count] of [
      [true, FAVOURITES.faction],
      [false, FAVOURITES.neutral],
    ] as const) {
      const from = pool.filter((b) => (b.faction === faction) === mine)
      for (let i = 0; i < count; i++) {
        const [b] = from.splice(rng.int(0, from.length - 1), 1)
        if (b) favourites.add(b.id)
      }
    }
  }
  const player: Player = {
    ctx: runCtx,
    defs: def,
    favourites,
  }
  const log: RunLog = { bot, faction, favourites: [...favourites], rounds: [], kingdoms: [] }
  let s = createRun({ seed, faction }, runCtx)
  while (s.phase !== 'over' && s.round <= LAST_ROUND) {
    if (s.phase === 'event') {
      s = playEvent(s, runCtx)
      continue
    }
    if (s.phase === 'reward') {
      if (bot === 'attentive') s = playReward(s, player)
      else {
        const r = chooseRelic(s, runCtx, s.relicChoices[0] ?? null)
        if (!r.ok) throw new Error(r.reason)
        s = r.state
      }
      continue
    }
    if (bot === 'attentive') s = playShop(s, player)
    else {
      s = shopPhase(s, { name: 'sim', opponents: 'pool' })
      if (bot !== 'simple') s = rearranged(s, player)
    }
    if (bot === 'attentive') {
      log.kingdoms.push({ round: s.round, run: index, faction, ...playerKingdom(s, runCtx) })
    }
    const { state, combat } = fight(s, runCtx, def, { snapshotEveryTicks: 0 })
    log.rounds.push({
      won: combat.winner === 'A',
      lost: combat.winner === 'B',
      seconds: combat.ticks / 10,
      timeout: combat.reason === 'timeout',
      lives: RUN_RULES.lives + state.lives - ENDLESS,
    })
    s = state
  }
  return log
}

// ── Synergies ───────────────────────────────────────────────────────────────────────────────

/** Les choix de partenaires d'un effet, ou `null` si l'effet ne dépend de rien autour de lui. */
function partners(e: Effect): Selector[] | null {
  // Une pénalité (Gold Vein Shaft) n'est pas une synergie.
  if (e.kind === 'production' && e.perSecond < 0) return null
  const filtered = (s: Selector) => s.area !== 'grid' || Object.keys(s).length > 1
  const out: Selector[] = []
  if ('target' in e && filtered(e.target)) out.push(e.target)
  if ('per' in e && e.per && e.kind !== 'requires') out.push(e.per)
  if ('action' in e && 'target' in e.action && typeof e.action.target === 'object') {
    out.push(e.action.target)
  }
  const position = e.kind !== 'requires' && 'when' in e && e.when !== undefined
  const tags = 'perDistinctTag' in e && e.perDistinctTag === true
  return out.length > 0 || position || tags ? out : null
}
const synergyIds = () =>
  Object.keys(EFFECTS).filter((id) => (EFFECTS[id] ?? []).some((e) => partners(e) !== null))

function without(id: string): EffectLibrary {
  return { ...EFFECTS, [id]: (EFFECTS[id] ?? []).filter((e) => partners(e) === null) }
}
function matching(sel: Selector, id: string): boolean {
  const d = def(id)
  return (
    (sel.buildingId === undefined || sel.buildingId === id) &&
    (sel.buildingIds === undefined || sel.buildingIds.includes(id)) &&
    (sel.tag === undefined || d.tags.includes(sel.tag)) &&
    (sel.anyTag === undefined || sel.anyTag.some((t) => d.tags.includes(t))) &&
    (sel.faction === undefined || d.faction === sel.faction) &&
    (sel.notFaction === undefined || d.faction !== sel.notFaction)
  )
}
const compute = (k: Pick<Kingdom, 'placements' | 'effects' | 'plots'>, lib: EffectLibrary) =>
  computeKingdom(k.placements, def, lib, DEFAULT_RULES, k.effects, k.plots)
const signature = (k: Kingdom, lib: EffectLibrary) =>
  JSON.stringify({ ...compute(k, lib), board: null })

/** Sceaux dépensés dans un bâtiment : un niveau de plus demande deux exemplaires du précédent. */
const invested = (p: Placement) => def(p.buildingId).price * 2 ** ((p.level ?? 1) - 1)

const ALL_CELLS = new Set(Array.from({ length: BOARD_WIDTH * BOARD_HEIGHT }, (_, i) => i))
/**
 * Montage dédié : le bâtiment, jusqu'à 3 partenaires, puis les bâtiments du royaume `base`
 * jusqu'au même budget, sur tout le plateau. On garde le tirage de partenaires où la synergie
 * change le plus le bilan du royaume complet (une production ne vaut que si elle est consommée).
 */
function idealKingdom(id: string, base: Kingdom, seed: number): Kingdom | null {
  const rng = new Rng(seed)
  const lib = without(id)
  const sels = (EFFECTS[id] ?? []).flatMap((e) => partners(e) ?? [])
  const pool = buildingPool(ctx.catalog, base.faction, ctx.meta).filter((b) =>
    sels.some((s) => matching(s, b.id)),
  )
  const budget = base.placements.reduce((n, p) => n + invested(p), 0)
  const put = (list: Placement[], buildingId: string, level = 1): Placement[] | null => {
    // Un Bosquet (B57) a eu le temps de grandir.
    const size = buildingId === 'B57' ? { size: Math.min(4, base.round) } : {}
    const item = { uid: `I-${list.length}`, buildingId, level, ...size }
    const pose = bestPose(list, item, ALL_CELLS, [], base.effects, def)
    return pose && [...list, { ...item, origin: pose.origin, rotation: pose.rotation }]
  }
  let best: { k: Kingdom; gain: number } | null = null
  for (let t = 0; t < (pool.length > 0 ? 5 : 1); t++) {
    let list = put([], id) ?? []
    for (let i = 0; i < 3 && pool.length > 0; i++) {
      const partner = pool[rng.int(0, pool.length - 1)]
      if (partner) list = put(list, partner.id) ?? list
    }
    let left = budget - list.reduce((n, p) => n + invested(p), 0)
    if (left < 0) continue
    for (const p of base.placements) {
      if (p.buildingId === id || invested(p) > left) continue
      const next = put(list, p.buildingId, p.level)
      if (!next) continue
      list = next
      left -= invested(p)
    }
    const k = { ...base, placements: tidy(list, ALL_CELLS, [], base.effects, def), plots: [] }
    const gain = kingdomScore(compute(k, EFFECTS)) - kingdomScore(compute(k, lib))
    if (!best || gain > best.gain) best = { k, gain }
  }
  return best?.k ?? null
}

// ── Combats appariés ────────────────────────────────────────────────────────────────────────

let foes: Kingdom[] = []
const DUELS = 16
/**
 * Gain (en points de victoire) de `full` sur `bare`, contre les mêmes royaumes de la manche.
 * Sans `bare`, l'écart à 50 % de victoires.
 */
function gain(
  full: Kingdom,
  bare: Kingdom | null,
  seed: number,
  lib: EffectLibrary = EFFECTS,
  avoid?: string,
  foeRound = full.round,
): number {
  const pool = foes.filter(
    (f) =>
      f.round === foeRound &&
      f.run !== full.run &&
      !(avoid && f.placements.some((p) => p.buildingId === avoid)),
  )
  const rng = new Rng(seed)
  let total = 0
  for (let i = 0; i < DUELS; i++) {
    const b = pool[rng.int(0, pool.length - 1)]
    if (!b) return 0
    const score = (a: Kingdom, library: EffectLibrary) => {
      const { winner } = simulateCombat({
        seed: seed + i,
        a,
        b,
        defs: def,
        library,
        rules: { baseHp: kingdomHp(RUN_RULES, full.round), snapshotEveryTicks: 0 },
      })
      return winner === 'A' ? 1 : winner === 'draw' ? 0.5 : 0
    }
    total += score(full, EFFECTS) - (bare ? score(bare, lib) : 0.5)
  }
  return (100 * total) / DUELS
}

/**
 * Manche dont les royaumes sont à la hauteur de `k` (environ 50 % de victoires). Un montage dédié
 * occupe tout le plateau : contre sa propre manche il gagnerait toujours, et rien ne se verrait.
 */
function matchedRound(k: Kingdom, seed: number, avoid: string): number {
  let low = 1
  let high = LAST_ROUND
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (gain(k, null, seed, EFFECTS, avoid, mid) > 0) low = mid + 1
    else high = mid
  }
  return low
}

type Task =
  | { type: 'foes'; foes: Kingdom[] }
  | { type: 'runs'; bot: Bot; from: number; to: number }
  | { type: 'strength'; runs: Kingdom[][] }
  | { type: 'remove'; id: string; kingdoms: Kingdom[] }
  | { type: 'synergy'; id: string; kingdoms: Kingdom[]; bases: Kingdom[] }
  | { type: 'plot'; id: string; kingdoms: Kingdom[] }

/** Un bâtiment retiré : gain perdu et Sceaux investis, par royaume. */
interface Removal {
  gains: number[]
  seals: number[]
}
interface SynergyResult {
  present: number
  active: number
  gains: number[]
  ideal: number[]
}

function work(task: Task): unknown {
  const seedOf = (k: Kingdom, id: string) => deriveSeed('duel', id, k.run, k.round)
  switch (task.type) {
    case 'foes':
      foes = task.foes
      return null
    case 'runs':
      return Array.from({ length: task.to - task.from }, (_, i) => playRun(task.bot, task.from + i))
    case 'strength':
      // Force d'une run : victoires (en %) de ses royaumes contre ceux des autres runs.
      return task.runs.map((list) => mean(list.map((k) => 50 + gain(k, null, seedOf(k, 'run')))))
    case 'remove': {
      const out: Removal = { gains: [], seals: [] }
      for (const k of task.kingdoms) {
        // Le plus gros exemplaire du bâtiment, s'il y en a plusieurs.
        const target = k.placements
          .filter((p) => p.buildingId === task.id)
          .sort((a, b) => (b.level ?? 1) - (a.level ?? 1))[0]
        if (!target) continue
        const bare = { ...k, placements: k.placements.filter((p) => p !== target) }
        out.gains.push(gain(k, bare, seedOf(k, task.id)))
        out.seals.push(invested(target))
      }
      return out
    }
    case 'synergy': {
      const { id } = task
      const lib = without(id)
      const out: SynergyResult = { present: 0, active: 0, gains: [], ideal: [] }
      for (const k of task.kingdoms) {
        out.present++
        if (signature(k, EFFECTS) === signature(k, lib)) continue
        out.active++
        out.gains.push(gain(k, k, seedOf(k, id), lib, id))
      }
      for (const base of task.bases) {
        const k = idealKingdom(id, base, seedOf(base, id))
        if (!k) continue
        const seed = seedOf(base, id)
        out.ideal.push(gain(k, k, seed, lib, id, matchedRound(k, seed, id)))
      }
      return out
    }
    case 'plot': {
      const out: SynergyResult = { present: 0, active: 0, gains: [], ideal: [] }
      for (const k of task.kingdoms) {
        const bare = { ...k, plots: k.plots.filter((p) => p.plotId !== task.id) }
        out.present++
        if (signature(k, EFFECTS) === signature(bare, EFFECTS)) continue
        out.active++
        out.gains.push(gain(k, bare, seedOf(k, task.id)))
      }
      return out
    }
  }
}

// ── Processus de calcul ─────────────────────────────────────────────────────────────────────

const self = fileURLToPath(import.meta.url)
class Crew {
  private readonly crew = Array.from({ length: JOBS }, () =>
    fork(self, ['--child', ...process.argv.slice(2)], { serialization: 'advanced' }),
  )
  private ask<T>(child: ReturnType<typeof fork>, task: Task): Promise<T> {
    return new Promise((resolve, reject) => {
      const onExit = (code: number | null) => reject(new Error(`Calcul interrompu (${code})`))
      child.once('exit', onExit)
      child.once('message', (m) => {
        child.off('exit', onExit)
        resolve(m as T)
      })
      child.send(task)
    })
  }
  /** Résultats dans l'ordre des tâches : le rapport ne dépend pas du nombre de processus. */
  async map<T>(tasks: readonly Task[]): Promise<T[]> {
    const out: T[] = []
    let next = 0
    await Promise.all(
      this.crew.map(async (child) => {
        while (next < tasks.length) {
          const i = next++
          out[i] = await this.ask<T>(child, tasks[i] as Task)
        }
      }),
    )
    return out
  }
  async all(task: Task): Promise<void> {
    await Promise.all(this.crew.map((c) => this.ask(c, task)))
  }
  stop(): void {
    for (const c of this.crew) c.disconnect()
  }
}

// ── Statistiques ────────────────────────────────────────────────────────────────────────────

const sum = (v: readonly number[]) => v.reduce((a, b) => a + b, 0)
const mean = (v: readonly number[]) => (v.length ? sum(v) / v.length : 0)
/** Erreur type de la moyenne. */
function error(v: readonly number[]): number {
  if (v.length < 2) return Number.POSITIVE_INFINITY
  const m = mean(v)
  return Math.sqrt(sum(v.map((x) => (x - m) ** 2)) / (v.length - 1) / v.length)
}

interface Building {
  id: string
  n: number
  /** Points de victoire perdus quand on le retire. */
  gain: number
  se: number
  seals: number
  /** Écart avec ce que rapportent d'habitude autant de Sceaux. */
  excess: number
  /** Points de victoire en plus, contre les autres runs, quand la run le cherche. */
  draft: number
  draftSe: number
}
interface Synergy extends SynergyResult {
  id: string
}
interface Difficulty {
  bot: Bot
  runs: number
  lost: number[]
  jump: number[]
  z: number[]
  ends: number[]
  timeout: number[]
  blaze: number[]
  seconds: number[]
  victories: number
  victoriesBy: Partial<Record<PlayableFaction, number>>
}

const isEliteIndex = (i: number) => (i + 1) % RUN_RULES.eliteEvery === 0
function difficulty(bot: Bot, logs: readonly RunLog[]): Difficulty {
  const at = <T>(f: (r: RoundLog) => T, i: number) => logs.map((l) => f(l.rounds[i] as RoundLog))
  const rounds = Array.from({ length: LAST_ROUND }, (_, i) => i)
  const lost = rounds.map((i) => mean(at((r) => Number(r.lost), i)))
  const jump = lost.map((p, i) => {
    // Voisines : la manche normale la plus proche de chaque côté (les élites sont plus dures).
    const normal = rounds.filter((r) => r !== i && !isEliteIndex(r))
    const around = [
      lost[normal.filter((r) => r < i).at(-1) ?? -1],
      lost[normal.find((r) => r > i) ?? -1],
    ].filter((x) => x !== undefined)
    return p - mean(around)
  })
  const z = jump.map((j, i) => {
    const p = lost[i] ?? 0
    return j / Math.sqrt(((i === 0 ? 2 : 1.5) * Math.max(p * (1 - p), 0.01)) / logs.length)
  })
  // Vraie fin de run : 0 vie ou 10 victoires, au premier des deux.
  const ends = rounds.map(() => 0)
  let victories = 0
  const by = new Map<PlayableFaction, number[]>()
  for (const l of logs) {
    let wins = 0
    let victory = 0
    for (const [i, r] of l.rounds.entries()) {
      wins += Number(r.won)
      if (r.lives <= 0) {
        ends[i] = (ends[i] ?? 0) + 1 / logs.length
        break
      }
      if (wins >= RUN_RULES.winsToWin) {
        victory = 1
        break
      }
    }
    victories += victory / logs.length
    by.set(l.faction, [...(by.get(l.faction) ?? []), victory])
  }
  return {
    bot,
    runs: logs.length,
    lost,
    jump,
    z,
    ends,
    timeout: rounds.map((i) => mean(at((r) => Number(r.timeout), i))),
    blaze: rounds.map((i) =>
      mean(at((r) => Number(r.seconds > DEFAULT_RULES.blazeFromSeconds), i)),
    ),
    seconds: rounds.map((i) => mean(at((r) => r.seconds, i))),
    victories,
    victoriesBy: Object.fromEntries([...by].map(([f, v]) => [f, mean(v)])),
  }
}

/** Effet causal d'être « favori » (tiré au sort) sur la force de la run, à faction égale. */
function draftValue(
  id: string,
  logs: readonly RunLog[],
  strength: ReadonlyMap<RunLog, number>,
): { value: number; se: number } {
  const wins = (l: RunLog) => strength.get(l) ?? 50
  const faction = def(id).faction
  let value = 0
  let variance = 0
  let weight = 0
  for (const f of PLAYABLE_FACTIONS) {
    if (faction !== 'neutral' && faction !== f) continue
    const mine = logs.filter((l) => l.faction === f)
    const yes = mine.filter((l) => l.favourites.includes(id)).map(wins)
    const no = mine.filter((l) => !l.favourites.includes(id)).map(wins)
    if (yes.length < 2 || no.length < 2) continue
    value += yes.length * (mean(yes) - mean(no))
    variance += yes.length ** 2 * (error(yes) ** 2 + error(no) ** 2)
    weight += yes.length
  }
  return weight
    ? { value: value / weight, se: Math.sqrt(variance) / weight }
    : { value: 0, se: Number.POSITIVE_INFINITY }
}

/** Droite des moindres carrés : gain attendu pour un nombre de Sceaux. */
function fit(points: readonly { x: number; y: number }[]): (x: number) => number {
  const mx = mean(points.map((p) => p.x))
  const my = mean(points.map((p) => p.y))
  const slope =
    sum(points.map((p) => (p.x - mx) * (p.y - my))) / sum(points.map((p) => (p.x - mx) ** 2))
  return (x) => my + slope * (x - mx)
}

// Seuils des signalements : un écart doit être net (3 erreurs types) et assez grand pour compter.
const isHeavy = (b: Building) => b.excess >= 5 && b.excess / b.se >= 3
const isStrong = (b: Building) => isHeavy(b) && b.draft / b.draftSe >= 2
const isWeak = (b: Building) => b.excess <= -5 && b.excess / b.se <= -3 && b.draft / b.draftSe <= -2
const low = (v: readonly number[]) => mean(v) + 2 * error(v) < 2
/**
 * La synergie rapporte moins de 2 points dans son montage dédié, et aussi dans les royaumes joués
 * dès qu'elle y est assez souvent active pour en juger.
 */
const isUseless = (s: Synergy) =>
  s.ideal.length >= 20 && low(s.ideal) && (s.gains.length < MIN_ACTIVE || low(s.gains))
const MIN_ACTIVE = 15
/** Utile dans son montage, mais presque jamais active dans les royaumes joués. */
const isRare = (s: Synergy) =>
  !isUseless(s) && s.present >= 30 && s.active / s.present < 0.25 && mean(s.ideal) >= 2
const spikes = (d: Difficulty) =>
  d.jump.flatMap((j, i) =>
    j >= (isEliteIndex(i) ? 0.15 : 0.05) && (d.z[i] ?? 0) >= 3 ? [i + 1] : [],
  )

// ── Rapport ─────────────────────────────────────────────────────────────────────────────────

const num = (x: number, digits = 1) =>
  Number.isFinite(x) ? x.toFixed(digits).replace('.', ',').replace('-', '−') : '—'
const signed = (x: number, digits = 1) => (x > 0 ? '+' : '') + num(x, digits)
const pct = (x: number) => `${Math.round(100 * x)} %`
const FACTION: Record<Faction, string> = {
  neutral: 'Neutre',
  crown: 'Couronne',
  dwarves: 'Nains',
  elves: 'Elfes',
  necropolis: 'Nécropole',
}
const table = (head: string[], rows: string[][]) =>
  rows.length === 0
    ? '_Aucun._'
    : [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n')

function report(
  list: readonly Building[],
  synergies: readonly Synergy[],
  plotSynergies: readonly Synergy[],
  levels: readonly Difficulty[],
): string {
  const name = (id: string) => `${def(id).name} (${id})`
  const text = (id: string) =>
    (def(id) as unknown as { effectText: string }).effectText.replaceAll('|', '/')
  const bRow = (b: Building) => [
    name(b.id),
    FACTION[def(b.id).faction],
    num(b.seals),
    String(b.n),
    `${signed(b.gain)} ± ${num(2 * b.se)}`,
    signed(b.excess),
    `${signed(b.draft)} ± ${num(2 * b.draftSe)}`,
  ]
  const bHead = ['Bâtiment', 'Faction', 'Sceaux', 'Royaumes', 'Gain', 'Écart au prix', 'Recherché']
  const sRow = (s: Synergy) => [
    name(s.id),
    text(s.id),
    s.present ? pct(s.active / s.present) : '—',
    s.gains.length >= MIN_ACTIVE ? `${signed(mean(s.gains))} ± ${num(2 * error(s.gains))}` : '—',
    s.ideal.length > 1 ? `${signed(mean(s.ideal))} ± ${num(2 * error(s.ideal))}` : '—',
  ]
  const sHead = ['Bâtiment', 'Effet', 'Active', 'Gain en jeu', 'Gain en montage dédié']
  const strong = list.filter(isStrong).sort((a, b) => b.excess - a.excess)
  const watch = list
    .filter((b) => isHeavy(b) && !isStrong(b))
    .sort((a, b) => b.excess - a.excess)
    .slice(0, 12)
  const weak = list.filter(isWeak).sort((a, b) => a.excess - b.excess)
  const rounds = Array.from({ length: LAST_ROUND }, (_, i) => String(i + 1))
  const plotName = (id: string) => ctx.catalog.plots.find((p) => p.id === id)?.name ?? id
  return `# Rapport d'équilibrage

> Généré par \`pnpm balance:sim\`. Ne pas modifier à la main. Méthode et limites : [README](README.md).

${levels.map((d) => `${BOT_LABEL[d.bot]} : ${d.runs} runs`).join(' · ')}. Le « ± » est l'intervalle à 95 %.

## Bâtiments trop forts

Signalés si leur retrait coûte au moins 5 points de victoire de plus que d'habitude pour leur prix
**et** si les runs qui les cherchent gagnent nettement plus.

${table(bHead, strong.map(bRow))}

### À surveiller

Aussi décisifs une fois en place, mais les chercher à tout prix ne fait pas nettement gagner :
bâtiment pivot (producteur), bon seulement dans certains royaumes, ou trop peu de runs pour trancher.

${table(bHead, watch.map(bRow))}

### Trop faibles (mêmes critères, à l'envers)

${table(bHead, weak.map(bRow))}

## Synergies inutiles

Elles rapportent moins de 2 points de victoire, dans un montage construit pour elles comme dans
les royaumes joués (« — » : trop rarement actives en jeu pour le dire).

${table(sHead, synergies.filter(isUseless).map(sRow))}

### Utiles mais presque jamais actives

Bonnes dans leur montage, actives dans moins d'un royaume sur quatre qui a le bâtiment.

${table(sHead, synergies.filter(isRare).map(sRow))}

### Bonus de parcelles

Mesurés seulement dans les royaumes joués (pas de montage dédié).

${table(
  ['Parcelle', 'Royaumes', 'Bonus actif', 'Gain quand il est actif'],
  plotSynergies.map((s) => [
    `${plotName(s.id)} (${s.id})`,
    String(s.present),
    s.present ? pct(s.active / s.present) : '—',
    s.gains.length > 1 ? `${signed(mean(s.gains))} ± ${num(2 * error(s.gains))}` : '—',
  ]),
)}

## Difficulté

Un pic est une manche perdue au moins 5 points de plus que la moyenne des manches normales voisines
(la manche 1 est comparée à la manche 2). Les élites (É) sont plus dures exprès : pic à partir de 15 points.

${levels
  .map(
    (d) => `### ${BOT_LABEL[d.bot]}

Runs gagnées : **${pct(d.victories)}** (${Object.entries(d.victoriesBy)
      .map(([f, v]) => `${FACTION[f as Faction]} ${pct(v)}`)
      .join(', ')}). Pics : ${spikes(d).length ? `**manche ${spikes(d).join(', ')}**` : 'aucun'}.

${table(
  ['Manche', ...rounds.map((r) => (isEliteIndex(Number(r) - 1) ? `${r} É` : r))],
  [
    ['Combats perdus', ...d.lost.map(pct)],
    ['Écart aux voisines', ...d.jump.map((j) => signed(100 * j, 0))],
    ['Runs qui finissent là', ...d.ends.map(pct)],
    ['Durée moyenne (s)', ...d.seconds.map((s) => num(s, 0))],
    [`Embrasement (plus de ${DEFAULT_RULES.blazeFromSeconds} s)`, ...d.blaze.map(pct)],
    ['Fin au temps limite', ...d.timeout.map(pct)],
  ],
)}`,
  )
  .join('\n\n')}

## Tous les bâtiments

${table(bHead, [...list].sort((a, b) => b.excess - a.excess).map(bRow))}

## Toutes les synergies

${table(sHead, [...synergies].sort((a, b) => mean(a.ideal) - mean(b.ideal)).map(sRow))}
`
}

// ── Programme principal ─────────────────────────────────────────────────────────────────────

/** Au plus `n` royaumes, un seul par run (les manches d'une même run se ressemblent trop). */
function sample(kingdoms: readonly Kingdom[], n: number, salt: string): Kingdom[] {
  const rng = new Rng(deriveSeed('sample', salt))
  const byRun = new Map<number, Kingdom[]>()
  for (const k of kingdoms) byRun.set(k.run, [...(byRun.get(k.run) ?? []), k])
  return [...byRun.values()]
    .map((list) => ({ k: list[rng.int(0, list.length - 1)] as Kingdom, r: rng.next() }))
    .sort((a, b) => a.r - b.r)
    .slice(0, n)
    .map((x) => x.k)
}

async function main(): Promise<void> {
  const started = Date.now()
  const log = (m: string) =>
    process.stderr.write(`[${Math.round((Date.now() - started) / 1000)} s] ${m}\n`)
  const crew = new Crew()
  const chunk = 20
  const runsOf = (bot: Bot, n: number): Task[] =>
    Array.from({ length: Math.ceil(n / chunk) }, (_, i) => ({
      type: 'runs',
      bot,
      from: i * chunk,
      to: Math.min(n, (i + 1) * chunk),
    }))
  const logs = (
    await crew.map<RunLog[]>([
      ...runsOf('attentive', RUNS),
      ...runsOf('average', RUNS),
      ...runsOf('simple', RUNS),
      ...runsOf('beginner', Math.ceil(RUNS / 4)),
    ])
  ).flat()
  const attentive = logs.filter((l) => l.bot === 'attentive')
  log(`${logs.length} runs jouées`)

  // Les deux premières manches n'ont presque que le kit de départ : rien à y mesurer.
  const kingdoms = attentive.flatMap((l) => l.kingdoms).filter((k) => k.round >= 3)
  await crew.all({
    type: 'foes',
    foes: Array.from({ length: LAST_ROUND - 2 }, (_, i) =>
      sample(
        kingdoms.filter((k) => k.round === i + 3),
        150,
        `foes${i}`,
      ),
    ).flat(),
  })
  const packs = Array.from({ length: Math.ceil(attentive.length / chunk) }, (_, i) =>
    attentive.slice(i * chunk, (i + 1) * chunk),
  )
  const strengths = await crew.map<number[]>(
    packs.map((pack) => ({
      type: 'strength',
      runs: pack.map((l) => l.kingdoms.filter((k) => k.round >= 4 && k.round % 2 === 0)),
    })),
  )
  const strength = new Map(attentive.map((l, i) => [l, strengths.flat()[i] ?? 50]))
  log('force des runs mesurée')
  const having = new Map<string, Kingdom[]>()
  for (const k of kingdoms) {
    for (const id of new Set([
      ...k.placements.map((p) => p.buildingId),
      ...k.plots.map((p) => p.plotId),
    ])) {
      const list = having.get(id)
      if (list) list.push(k)
      else having.set(id, [k])
    }
  }
  const ids = buildings.map((b) => b.id)
  const removals = await crew.map<Removal>(
    ids.map((id) => ({
      type: 'remove',
      id,
      kingdoms: sample(having.get(id) ?? [], 400, id),
    })),
  )
  log('retraits mesurés')
  const middle = kingdoms.filter((k) => k.round >= 5 && k.round <= 10)
  const synIds = synergyIds()
  const synergies = await crew.map<SynergyResult>(
    synIds.map((id) => {
      const f = def(id).faction
      return {
        type: 'synergy',
        id,
        kingdoms: sample(having.get(id) ?? [], 300, `syn${id}`),
        bases: sample(
          middle.filter((k) => f === 'neutral' || k.faction === f),
          40,
          `base${id}`,
        ),
      }
    }),
  )
  log('synergies mesurées')
  const plotIds = Object.keys(PLOTS).filter((id) => PLOTS[id]?.combat)
  const plotResults = await crew.map<SynergyResult>(
    plotIds.map((id) => ({
      type: 'plot',
      id,
      kingdoms: sample(having.get(id) ?? [], 300, `plot${id}`),
    })),
  )
  crew.stop()

  const raw = ids.map((id, i) => {
    const r = removals[i] as Removal
    return { id, n: r.gains.length, gain: mean(r.gains), se: error(r.gains), seals: mean(r.seals) }
  })
  const expected = fit(raw.filter((b) => b.n >= 30).map((b) => ({ x: b.seals, y: b.gain })))
  const list: Building[] = raw.map((b) => {
    const draft = draftValue(b.id, attentive, strength)
    return {
      ...b,
      excess: b.n ? b.gain - expected(b.seals) : 0,
      draft: draft.value,
      draftSe: draft.se,
    }
  })
  const syn: Synergy[] = synergies.map((s, i) => ({ id: synIds[i] ?? '', ...s }))
  const plotSyn: Synergy[] = plotResults.map((s, i) => ({ id: plotIds[i] ?? '', ...s }))
  const levels = (['simple', 'average', 'attentive', 'beginner'] as const).map((bot) =>
    difficulty(
      bot,
      logs.filter((l) => l.bot === bot),
    ),
  )

  if (CHECK) {
    const strongest = [...list].filter(isStrong).sort((a, b) => b.excess - a.excess)[0]
    for (const b of [...list].sort((x, y) => y.excess - x.excess).slice(0, 5)) {
      log(
        `${b.id} : écart ${signed(b.excess)} ± ${num(2 * b.se)}, recherché ${signed(b.draft)} ± ${num(2 * b.draftSe)}`,
      )
    }
    const checks: [string, boolean][] = [
      [
        `${PLANTED.strong} (dégâts ×2,5) signalé, en tête des bâtiments trop forts`,
        strongest?.id === PLANTED.strong,
      ],
      [
        `${PLANTED.useless} (aura vidée) signalé comme synergie inutile`,
        syn.some((s) => s.id === PLANTED.useless && isUseless(s)),
      ],
      [
        `manche ${PLANTED.round} (adversaires de la manche ${PLANTED.round + 4}) signalée comme pic`,
        levels.every((d) => spikes(d).includes(PLANTED.round)),
      ],
    ]
    for (const [label, ok] of checks) console.log(`${ok ? 'OK    ' : 'ÉCHEC '} ${label}`)
    if (checks.some(([, ok]) => !ok)) process.exitCode = 1
    return
  }
  const out = join(dirname(self), '../RAPPORT.md')
  writeFileSync(out, report(list, syn, plotSyn, levels))
  log(`rapport écrit : ${out}`)
}

setup()
if (process.argv.includes('--child')) {
  // Priorité basse : la machine reste utilisable pendant le calcul.
  setPriority(10)
  process.on('message', (task: Task) => process.send?.(work(task) ?? null))
} else await main()
