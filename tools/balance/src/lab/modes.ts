/**
 * Laboratoire de règles : six façons de jouer avec les briques existantes (bâtiments, parcelles,
 * reliques, combat), plus la règle actuelle comme témoin. Logique pure, partagée par la page
 * jouable (`play.ts`) et les mesures (`measure.ts`). Le jeu lui-même ne s'en sert pas.
 */
import { buildings, opponents, plots, relics } from '@kingsplot/data'
import {
  buildingPool,
  type CombatOrder,
  type CombatResult,
  chooseRelic,
  createRun,
  deriveSeed,
  income,
  kingdomHp,
  type Offer,
  type Opponent,
  PLAYABLE_FACTIONS,
  type PlayableFaction,
  pickByRarity,
  pickOpponent,
  playerKingdom,
  plotPool,
  Rng,
  RUN_RULES,
  type RunCatalog,
  type RunContext,
  type RunState,
  rarityWeights,
  relicOffer,
  simulateCombat,
  startRound,
} from '@kingsplot/engine'
import { evolved, fuse, library, RECIPES } from './recipes.js'

export type ModeId = 'temoin' | 'recettes' | 'route' | 'pari' | 'ordres' | 'bastion' | 'cartes'

export interface Mode {
  id: ModeId
  name: string
  /** Ce qu'on cherche à faire ressentir. */
  promise: string
  rules: string
}

/** Réglages des styles : tout se change ici. */
export const TUNING = {
  route: {
    steps: 9,
    lives: 3,
    goal: 18,
    /** Éclaireurs par étape : chacun donne une estimation du combat à venir. */
    scouts: 2,
    /** Écart de manche de l'adversaire, points, Sceaux en plus, relique à la clé. */
    foes: [
      { label: 'Facile', shift: -1, points: 1, seals: 0, relic: false },
      { label: 'Équilibré', shift: 0, points: 2, seals: 2, relic: false },
      { label: 'Dangereux', shift: 2, points: 4, seals: 3, relic: true },
    ],
  },
  /** Couronnes en jeu après n victoires ; première défaite : la moitié, seconde : tout le reste. */
  pari: { pot: [0, 1, 3, 6, 10, 15, 22, 30, 40, 52, 66, 82, 100, 120, 145] },
  ordres: { lives: 3, goal: 7, foeShift: 1 },
  /**
   * `rest` : PV rendus après chaque vague, en plus de `repair` si on répare. `lastStand` : PV
   * avec lesquels on repart après la seule défaite permise. Un boss toutes les `bossEvery` vagues.
   */
  bastion: {
    goal: 10,
    bossEvery: 5,
    repair: 0.45,
    rest: 0.2,
    bossRest: 0.5,
    lastStand: 0.5,
    seals: 6,
    foeShift: -1,
  },
  /** Chance qu'un bâtiment de la caravane soit à moitié prix (Recettes, Le bastion). */
  sale: 0.1,
  /** Chance que la caravane apporte l'ingrédient qui manque à une recette commencée. */
  partner: 0.5,
  cartes: { lives: 3, goal: 7, picks: 3, foeShift: 1 },
} as const

export const MODES: readonly Mode[] = [
  {
    id: 'temoin',
    name: 'Règle actuelle',
    promise: 'Le témoin, pour comparer.',
    rules: '5 vies, 10 victoires. L’adversaire est imposé et reste caché jusqu’au combat.',
  },
  {
    id: 'recettes',
    name: 'Recettes',
    promise: 'La règle actuelle, avec les deux surprises qui lui manquaient.',
    rules:
      '5 vies, 10 victoires. Deux bâtiments compatibles qui se touchent deviennent un bâtiment évolué après le combat. Une offre sur dix est à moitié prix.',
  },
  {
    id: 'route',
    name: 'La route',
    promise: 'Choisir ses risques et construire contre un ennemi que l’on voit.',
    rules:
      'Avant chaque boutique, tu choisis un adversaire parmi trois, royaume visible. Deux éclaireurs par étape estiment tes chances. 18 points en 9 étapes, 3 vies.',
  },
  {
    id: 'pari',
    name: 'Quitte ou double',
    promise: 'S’arrêter à temps, ou tenter la victoire de trop.',
    rules:
      'Chaque victoire grossit ton trésor. Encaisse et arrête, ou continue. Première défaite : la moitié s’envole. Seconde : tu perds tout.',
  },
  {
    id: 'ordres',
    name: 'Ordres de guerre',
    promise: 'Agir pendant le combat, au bon moment.',
    rules:
      'Trois ordres par combat, une fois chacun : Assaut, Remparts, Ravitaillement. Adversaires plus forts. 7 victoires, 3 vies.',
  },
  {
    id: 'bastion',
    name: 'Le bastion',
    promise: 'Tenir encore une vague avec un royaume blessé.',
    rules:
      'Repousse 10 vagues. Tes PV perdus le restent, et tu vois la vague qui arrive. Boss aux vagues 5 et 10, connus dès le départ. Avec recettes et soldes. Une seule chute permise.',
  },
  {
    id: 'cartes',
    name: 'Pioche royale',
    promise: 'Des parties courtes, une décision forte à la fois.',
    rules:
      'Ni Sceaux ni boutique. À chaque manche, trois fois de suite, prends 1 carte parmi 3. 7 victoires, 3 vies.',
  },
]

export type OrderId = 'assaut' | 'remparts' | 'ravitaillement'
export const ORDERS: readonly { id: OrderId; name: string; text: (round: number) => string }[] = [
  { id: 'assaut', name: 'Assaut', text: () => '+6 Moral : +30 % de dégâts, qui retombent vite' },
  { id: 'remparts', name: 'Remparts', text: (r) => `+${wall(r)} Armure` },
  { id: 'ravitaillement', name: 'Ravitaillement', text: () => '+5 de chaque ressource' },
]
const wall = (round: number) => 6 + 2 * round

export function order(id: OrderId, tick: number, round: number): CombatOrder {
  const actions: CombatOrder['actions'] =
    id === 'assaut'
      ? [{ type: 'applyStatus', status: 'morale', amount: 6, target: 'self' }]
      : id === 'remparts'
        ? [{ type: 'gainArmor', amount: wall(round) }]
        : (['food', 'gold', 'wood', 'stone'] as const).map((resource) => ({
            type: 'gainResource',
            resource,
            amount: 5,
          }))
  return { tick, side: 'A', id, actions }
}

export type Phase = 'path' | 'shop' | 'after' | 'relic' | 'over'

export interface LabState {
  mode: ModeId
  phase: Phase
  run: RunState
  /** Adversaires proposés (La route), ou le seul adversaire de la manche. */
  foes: Opponent[]
  foe: number
  points: number
  /** Couronnes en jeu (Quitte ou double). */
  pot: number
  /** Part des PV restants (Le bastion). */
  hp: number
  /** Cartes déjà prises cette manche (Pioche royale). */
  picked: number
  /** Une pioche rejouée par manche. */
  redrawn: boolean
  /** Éclaireurs restants (La route). */
  scouts: number
  won: boolean
  /** Bâtiments évolués obtenus au dernier combat. */
  made: string[]
  /** La seule chute permise est déjà passée (Le bastion). */
  fallen: boolean
  /** Issue de la partie. `score` : points, couronnes ou vagues selon le style. */
  result: { success: boolean; score: number } | null
}

export const catalog = {
  buildings: [...buildings, ...evolved],
  plots,
  relics,
  opponents,
} as unknown as RunCatalog
export const ctx: RunContext = {
  catalog,
  meta: {
    unlockedBuildings: buildings.map((b) => b.id),
    unlockedFactions: [...PLAYABLE_FACTIONS],
    levels: {},
    bonuses: {},
  },
  rules: RUN_RULES,
}
const byId = new Map(catalog.buildings.map((b) => [b.id, b]))
export const defOf = (id: string) => {
  const b = byId.get(id)
  if (!b) throw new Error(`Bâtiment inconnu : ${id}`)
  return b
}
const plotShape = (id: string) => catalog.plots.find((p) => p.id === id)?.shape
const MAX_ROUND = Math.max(...opponents.map((o) => o.round))

export function foeAt(run: RunState, round: number, elite: boolean, salt: number): Opponent {
  const at = Math.min(MAX_ROUND, Math.max(1, round))
  const seed = deriveSeed(run.seed, 'lab', run.round, salt)
  const foe = pickOpponent(catalog.opponents ?? [], seed, at, elite, plotShape)
  if (!foe) throw new Error('Réserve d’adversaires vide')
  return foe
}

/** Recettes et soldes, comme dans les jeux de sac à dos. */
export const hasRecipes = (mode: ModeId) => mode === 'recettes' || mode === 'bastion'

export const isBoss = (wave: number) => wave % TUNING.bastion.bossEvery === 0
/** Boss du bastion : tiré une fois pour toute la partie, donc connu dès la première vague. */
export function bossAt(run: RunState, wave: number): Opponent {
  const seed = deriveSeed(run.seed, 'boss', wave)
  const foe = pickOpponent(catalog.opponents ?? [], seed, wave, true, plotShape)
  if (!foe) throw new Error('Réserve d’adversaires vide')
  return foe
}

/** Une caravane qui vient d'être tirée : parfois un ingrédient attendu, parfois des soldes. */
export function dressShop(s: LabState): LabState {
  if (!hasRecipes(s.mode)) return s
  const rng = new Rng(deriveSeed(s.run.seed, 'sale', s.run.round, s.run.shopRolls))
  const own = new Set([...s.run.buildings, ...s.run.reserve].map((b) => b.buildingId))
  const missing = RECIPES.flatMap(({ parts: [a = '', b = ''] }) =>
    own.has(a) === own.has(b) ? [] : [own.has(a) ? b : a],
  ).filter((id) => !s.run.shop.some((o) => o.id === id))
  const wanted =
    missing.length > 0 && rng.chance(TUNING.partner)
      ? missing[rng.int(0, missing.length - 1)]
      : undefined
  const slot = s.run.shop.findIndex((o) => o.kind === 'building' && !o.sold && !o.pinned)
  const stock = s.run.shop.map((o, i) =>
    wanted && i === slot ? { ...o, id: wanted, price: defOf(wanted).price } : o,
  )
  const shop = stock.map((o) =>
    rng.chance(TUNING.sale) && o.kind === 'building' && !o.sold
      ? { ...o, price: Math.ceil(o.price / 2) }
      : o,
  )
  return { ...s, run: { ...s.run, shop } }
}

const ROUTE_NAMES = ['Pierrefeu', 'Val-Doré', 'Sombreval', 'Hautepierre', 'Brumecombe', 'Clairbois']
const shiftOf = (mode: ModeId) =>
  mode === 'ordres' || mode === 'bastion' || mode === 'cartes' ? TUNING[mode].foeShift : 0

/** Prépare la manche courante de `s.run` : adversaires, puis route ou boutique. */
function prepare(before: LabState): LabState {
  const { mode } = before
  const { run, made } = hasRecipes(mode) ? fuse(before.run, ctx) : { run: before.run, made: [] }
  const s = { ...before, run, made }
  const elite = run.round % RUN_RULES.eliteEvery === 0
  const foes =
    mode === 'route'
      ? TUNING.route.foes.map((f, i) => ({
          ...foeAt(run, run.round + f.shift, false, i),
          name: ROUTE_NAMES[(run.seed + run.round + i) % ROUTE_NAMES.length] ?? '',
        }))
      : mode === 'bastion' && isBoss(run.round)
        ? [bossAt(run, run.round)]
        : [foeAt(run, run.round + shiftOf(mode), elite && mode !== 'bastion', 0)]
  const next: LabState = {
    ...s,
    foes,
    foe: 0,
    picked: 0,
    redrawn: false,
    scouts: mode === 'route' ? TUNING.route.scouts : 0,
    phase: mode === 'route' ? 'path' : 'shop',
  }
  return mode === 'cartes'
    ? { ...next, run: { ...run, seals: 0, shop: draw(next) } }
    : dressShop(next)
}

export function start(mode: ModeId, faction: PlayableFaction, seed: number): LabState {
  const run = createRun({ seed, faction }, ctx)
  const lives = mode === 'temoin' || mode === 'recettes' ? RUN_RULES.lives : mode === 'pari' ? 2 : 3
  return prepare({
    mode,
    phase: 'shop',
    run: { ...run, lives },
    foes: [],
    foe: 0,
    points: 0,
    pot: 0,
    hp: 1,
    picked: 0,
    redrawn: false,
    scouts: 0,
    won: false,
    made: [],
    fallen: false,
    result: null,
  })
}

/** Trois cartes gratuites : des bâtiments, et une parcelle à la deuxième prise. */
function draw(s: LabState): Offer[] {
  const { run } = s
  const rng = new Rng(deriveSeed(run.seed, 'cards', run.round, s.picked, s.redrawn ? 1 : 0))
  const weights = rarityWeights(RUN_RULES, {
    round: run.round + 1,
    lucky: false,
    earlyLegendaries: false,
  })
  const offers: Offer[] = []
  const add = (kind: Offer['kind'], id: string | undefined) => {
    if (id) offers.push({ kind, id, price: 0, pinned: false, sold: false })
  }
  if (s.picked === 1) add('plot', pickByRarity(rng, plotPool(catalog, run.faction), weights)?.id)
  let pool = buildingPool(catalog, run.faction, ctx.meta)
  while (offers.length < 3) {
    const b = pickByRarity(rng, pool, weights)
    if (!b) break
    add('building', b.id)
    pool = pool.filter((x) => x.id !== b.id)
  }
  return offers
}

/** Après une carte prise (ou passée) : la pioche suivante, ou plus rien. */
export function nextCard(s: LabState, run: RunState): LabState {
  const next = { ...s, run, picked: s.picked + 1 }
  const shop = next.picked < TUNING.cartes.picks ? draw(next) : []
  return { ...next, run: { ...run, seals: 0, shop } }
}

export function redraw(s: LabState): LabState {
  if (s.redrawn || s.picked >= TUNING.cartes.picks) return s
  const next = { ...s, redrawn: true }
  return { ...next, run: { ...s.run, shop: draw(next) } }
}

export function chooseFoe(s: LabState, foe: number): LabState {
  return { ...s, foe, phase: 'shop' }
}

export function battle(
  s: LabState,
  orders: readonly CombatOrder[] = [],
  salt = 0,
  foe = s.foes[s.foe],
  snapshotEveryTicks = 1,
): CombatResult {
  if (!foe) throw new Error('Pas d’adversaire')
  return simulateCombat({
    seed: deriveSeed(s.run.seed, 'combat', s.run.round, salt),
    defs: defOf,
    library,
    rules: { baseHp: kingdomHp(RUN_RULES, s.run.round), snapshotEveryTicks },
    orders,
    a: { ...playerKingdom(s.run, ctx), ...(s.mode === 'bastion' ? { hpRatio: s.hp } : {}) },
    b: { placements: foe.placements, plots: foe.plots ?? [] },
  })
}

const over = (s: LabState, success: boolean, score: number): LabState => ({
  ...s,
  phase: 'over',
  result: { success, score },
})

/** Applique l'issue du combat, selon le style. */
export function settle(s: LabState, combat: CombatResult): LabState {
  const won = combat.winner === 'A'
  const lost = combat.winner === 'B'
  const reward = s.mode === 'route' ? TUNING.route.foes[s.foe] : undefined
  const run: RunState = {
    ...s.run,
    wins: s.run.wins + (won ? 1 : 0),
    losses: s.run.losses + (lost ? 1 : 0),
    lives: s.run.lives - (lost && s.mode !== 'bastion' ? 1 : 0),
    seals: s.run.seals + income(RUN_RULES, s.run.round, won) + (won ? (reward?.seals ?? 0) : 0),
  }
  const next: LabState = { ...s, run, won, phase: 'after' }
  switch (s.mode) {
    case 'route': {
      const points = s.points + (won ? (reward?.points ?? 0) : 0)
      const at = { ...next, points }
      if (points >= TUNING.route.goal) return over(at, true, points)
      if (run.lives <= 0 || run.round >= TUNING.route.steps) return over(at, false, points)
      return won && reward?.relic ? offerRelic(at) : at
    }
    case 'pari': {
      if (won) {
        const step = TUNING.pari.pot
        const gain = (step[run.wins] ?? 0) - (step[run.wins - 1] ?? 0)
        const at = { ...next, pot: s.pot + gain }
        return run.round >= MAX_ROUND ? over(at, true, at.pot) : at
      }
      if (!lost) return next
      return run.lives <= 0
        ? over({ ...next, pot: 0 }, false, 0)
        : { ...next, pot: Math.floor(s.pot / 2) }
    }
    case 'bastion': {
      const { hp, maxHp } = combat.final.A
      const { goal, rest, bossRest, lastStand } = TUNING.bastion
      if (!won) {
        // Une chute permise, sauf à la dernière vague : la vague passe, sans compter.
        if (s.fallen || run.round >= goal) return over({ ...next, hp: 0 }, false, run.wins)
        return { ...next, hp: lastStand, fallen: true }
      }
      const boss = isBoss(run.round)
      const at = { ...next, hp: Math.min(1, hp / maxHp + (boss ? bossRest : rest)) }
      if (run.round >= goal) return over(at, true, run.wins)
      return boss ? offerRelic(at) : at
    }
    default: {
      const goal =
        s.mode === 'temoin' || s.mode === 'recettes' ? RUN_RULES.winsToWin : TUNING.ordres.goal
      if (run.wins >= goal) return over(next, true, run.wins)
      if (run.lives <= 0) return over(next, false, run.wins)
      return won && s.foes[s.foe]?.elite ? offerRelic(next) : next
    }
  }
}

function offerRelic(s: LabState): LabState {
  const relicChoices = relicOffer(s.run, ctx)
  return { ...s, phase: 'relic', run: { ...s.run, phase: 'reward', relicChoices } }
}

/** Relique prise (ou non) : manche suivante. */
export function takeRelic(s: LabState, id: string | null): LabState {
  const r = chooseRelic(s.run, ctx, id)
  if (!r.ok) throw new Error(r.reason)
  return prepare({ ...s, run: r.state })
}

export function nextRound(s: LabState): LabState {
  return prepare({ ...s, run: startRound(s.run, ctx) })
}

/** Quitte ou double : on garde le trésor et la partie s'arrête. */
export const cashOut = (s: LabState): LabState => over(s, true, s.pot)

export type Camp = 'repair' | 'relic' | 'seals'
/** Le bastion : ce qu'on fait entre deux vagues. */
export function camp(s: LabState, choice: Camp): LabState {
  if (choice === 'relic') return offerRelic(s)
  if (choice === 'repair') {
    return nextRound({ ...s, hp: Math.min(1, s.hp + TUNING.bastion.repair) })
  }
  return nextRound({ ...s, run: { ...s.run, seals: s.run.seals + TUNING.bastion.seals } })
}

/** Envoie un éclaireur : part de combats gagnés sur 12 essais, contre l'adversaire choisi. */
export function scout(s: LabState): { state: LabState; chance: number } | null {
  if (s.scouts <= 0) return null
  let wins = 0
  for (let k = 0; k < 12; k++) if (battle(s, [], 2000 + k, undefined, 0).winner === 'A') wins++
  return { state: { ...s, scouts: s.scouts - 1 }, chance: wins / 12 }
}
