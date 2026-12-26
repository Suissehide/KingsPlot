import { generateOpponent, type Opponent, pickOpponent } from '../ai/opponent.js'
import { type CombatResult, simulateCombat } from '../combat/simulate.js'
import { EFFECTS } from '../effects/library.js'
import { plotHasRunEffect } from '../effects/plots.js'
import { RELICS, relicCombatEffects, relicSupported } from '../effects/relics.js'
import type { GlobalEffect } from '../effects/types.js'
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  type Cell,
  footprint,
  inBounds,
  isBottomRowCell,
  manhattan,
  type Placement,
  type Rotation,
} from '../grid/grid.js'
import { Rng } from '../rng/rng.js'
import type { CombatRules } from '../rules.js'
import type { DefLookup, KingdomPlot } from '../stats/stats.js'
import { RESOURCES } from '../types.js'
import { buffEffects, drawEvent, type EventSimpleEffect, flatEffects } from './events.js'
import { META_RULES } from './meta.js'
import { income, kingdomHp, RUN_RULES, type RunRules } from './rules.js'
import {
  buildingPool,
  deriveSeed,
  pickByRarity,
  plotPool,
  rarityWeights,
  rerollCost,
  rollOffers,
} from './shop.js'
import type {
  CatalogBuilding,
  CatalogPlot,
  EventResult,
  Offer,
  OwnedBuilding,
  PlacedBuilding,
  PlacedPlot,
  PlayableFaction,
  RunCatalog,
  RunMeta,
  RunMode,
  RunState,
} from './types.js'

export interface RunContext {
  catalog: RunCatalog
  meta: RunMeta
  rules?: RunRules
}

export type RunOutcome = { ok: true; state: RunState } | { ok: false; reason: RunError }

export type RunError =
  | 'notEnoughSeals'
  | 'soldOut'
  | 'outOfBounds'
  | 'notOnPlot'
  | 'overlap'
  | 'reserveFull'
  | 'cannotMerge'
  | 'unknown'
  | 'plotNotEmpty'
  | 'plotLocked'
  | 'wrongPhase'
  | 'notEnoughLives'
  | 'nothingToLose'
  | 'cannotLevelUp'
  | 'plotNeedsBottomRow'
  | 'noGrove'

/** Où va un bâtiment acheté ou déplacé. */
export type Destination =
  | { to: 'board'; origin: Cell; rotation: Rotation }
  | { to: 'reserve' }
  | { to: 'merge'; targetUid: string }

/** Parcelle de départ de toute run (Village Square). */
export const STARTING_PLOT = 'P00'

const rulesOf = (ctx: RunContext) => ctx.rules ?? RUN_RULES
const fail = (reason: RunError): RunOutcome => ({ ok: false, reason })
const done = (state: RunState): RunOutcome => ({ ok: true, state })

function buildingOf(ctx: RunContext, id: string): CatalogBuilding {
  const same = (x: CatalogBuilding) => x.id === id
  const b = ctx.catalog.buildings.find(same) ?? ctx.catalog.evolutions?.find(same)
  if (!b) throw new Error(`Bâtiment inconnu : ${id}`)
  return b
}

function plotOf(ctx: RunContext, id: string): CatalogPlot {
  const p = ctx.catalog.plots.find((x) => x.id === id)
  if (!p) throw new Error(`Parcelle inconnue : ${id}`)
  return p
}

const key = (c: Cell) => `${c.x},${c.y}`

/** Cases constructibles : celles couvertes par une parcelle. */
export function plotCells(state: RunState, ctx: RunContext): Set<string> {
  const cells = new Set<string>()
  for (const p of state.plots) {
    for (const c of footprint(plotOf(ctx, p.plotId).shape, p.origin, p.rotation)) cells.add(key(c))
  }
  return cells
}

export function buildingCells(
  ctx: RunContext,
  b: Pick<PlacedBuilding, 'buildingId' | 'origin' | 'rotation'>,
): Cell[] {
  return footprint(buildingOf(ctx, b.buildingId).shape, b.origin, b.rotation)
}

/** Peut-on poser `buildingId` ici (en ignorant le bâtiment `ignoreUid`) ? */
export function canPlace(
  state: RunState,
  ctx: RunContext,
  buildingId: string,
  origin: Cell,
  rotation: Rotation,
  ignoreUid?: string,
): RunError | null {
  const cells = footprint(buildingOf(ctx, buildingId).shape, origin, rotation)
  if (!cells.every(inBounds)) return 'outOfBounds'
  const buildable = plotCells(state, ctx)
  if (!cells.every((c) => buildable.has(key(c)))) return 'notOnPlot'
  const taken = new Set<string>()
  for (const b of state.buildings) {
    if (b.uid === ignoreUid) continue
    for (const c of buildingCells(ctx, b)) taken.add(key(c))
  }
  if (cells.some((c) => taken.has(key(c)))) return 'overlap'
  return null
}

/** Peut-on poser la parcelle ici (en ignorant la parcelle `ignoreUid`) ? */
export function canPlacePlot(
  state: RunState,
  ctx: RunContext,
  plotId: string,
  origin: Cell,
  rotation: Rotation,
  ignoreUid?: string,
): RunError | null {
  const cells = footprint(plotOf(ctx, plotId).shape, origin, rotation)
  if (!cells.every(inBounds)) return 'outOfBounds'
  if (plotHasRunEffect(plotId, 'mustTouchBottomRow') && !cells.some(isBottomRowCell)) {
    return 'plotNeedsBottomRow'
  }
  const taken = new Set<string>()
  for (const p of state.plots) {
    if (p.uid === ignoreUid) continue
    for (const c of footprint(plotOf(ctx, p.plotId).shape, p.origin, p.rotation)) taken.add(key(c))
  }
  if (cells.some((c) => taken.has(key(c)))) return 'overlap'
  return null
}

function rng(state: RunState, ...tag: (string | number)[]): Rng {
  return new Rng(deriveSeed(state.seed, state.round, ...tag))
}

/**
 * Tire la caravane. `keep` : garder les offres épinglées ; `unpin` : elles perdent leur
 * épingle (nouvelle manche : une réservation vaut pour une manche).
 */
function roll(state: RunState, ctx: RunContext, keep: boolean, unpin = false): RunState {
  // Les cadeaux d'événements restent jusqu'à ce qu'on les prenne.
  const gifts = state.shop.filter((o) => o.gift && !o.sold)
  const rolled = rollOffers({
    rules: rulesOf(ctx),
    catalog: ctx.catalog,
    meta: ctx.meta,
    faction: state.faction,
    round: state.round,
    relics: state.relics,
    kept: keep ? state.shop.filter((o) => !o.gift) : [],
    wanted: missingIngredients(state, ctx),
    rng: rng(state, 'shop', state.shopRolls),
  })
  const shop = unpin ? rolled.map((o) => ({ ...o, pinned: false })) : rolled
  return {
    ...state,
    shop: [...applyDiscount(state, ctx, shop), ...gifts],
    shopRolls: state.shopRolls + 1,
  }
}

/** Réduction d'événement de la manche sur les bâtiments de sa faction (offres non vendues). */
function applyDiscount(state: RunState, ctx: RunContext, shop: Offer[]): Offer[] {
  const d = state.discount
  if (!d || d.round !== state.round) return shop
  return shop.map((o) =>
    o.kind === 'building' &&
    !o.sold &&
    !o.gift &&
    !o.pinned &&
    buildingOf(ctx, o.id).faction === d.faction
      ? { ...o, price: Math.max(0, o.price - d.amount) }
      : o,
  )
}

/** Valeurs de départ des champs d'événements (G-18). */
const EVENT_DEFAULTS = {
  event: null,
  lastEventRound: 0,
  seenEvents: [],
  eventResult: null,
  afterReward: 'nextRound',
  combatBuffs: [],
  freeRerolls: 0,
  discount: null,
  eliteRound: null,
  revealRound: null,
} as const satisfies Partial<RunState>

/**
 * Met à niveau une run sauvegardée par une version précédente (version 1 : sans événements).
 */
export function upgradeRun(
  saved: RunState | (Omit<RunState, 'version'> & { version: number }),
): RunState {
  if (saved.version === 2) return saved as RunState
  return {
    ...EVENT_DEFAULTS,
    seenEvents: [],
    combatBuffs: [],
    ...(saved as Partial<RunState>),
    version: 2,
  } as RunState
}

export interface NewRunInput {
  seed: number
  faction: PlayableFaction
  mode?: RunMode
}

export const modeOf = (state: Pick<RunState, 'bastion'>): RunMode =>
  state.bastion ? 'bastion' : 'classic'

/** Vies de départ : celles du mode, plus le bonus permanent. */
export function startingLives(ctx: RunContext, mode: RunMode): number {
  const rules = rulesOf(ctx)
  const base = mode === 'bastion' ? rules.bastion.lives : rules.lives
  return base + (ctx.meta.bonuses.lives ?? 0) * META_RULES.bonuses.lives.perRank
}

/** Victoires à atteindre, ou vagues à tenir au bastion. */
export function runGoal(ctx: RunContext, mode: RunMode): number {
  const rules = rulesOf(ctx)
  return mode === 'bastion' ? rules.bastion.waves : rules.winsToWin
}

/**
 * Nouvelle run : Village Square au centre avec ses bâtiments de départ (G-16), Sceaux de départ,
 * caravane de la manche 1.
 */
export function createRun(input: NewRunInput, ctx: RunContext): RunState {
  const rules = rulesOf(ctx)
  const bonus = (id: string) => ctx.meta.bonuses[id] ?? 0
  const square = plotOf(ctx, STARTING_PLOT)
  const [w, h] = square.shape.split('x').map(Number)
  const origin = { x: Math.floor((9 - (w ?? 3)) / 2), y: Math.floor((6 - (h ?? 2)) / 2) }
  const starters: PlacedBuilding[] = rules.startingBuildings.map((b, i) => ({
    uid: `A-${i + 1}`,
    buildingId: b.buildingId,
    level: 1,
    origin: { x: origin.x + b.x, y: origin.y + b.y },
    rotation: b.rotation,
  }))
  const state: RunState = {
    version: 2,
    seed: input.seed >>> 0,
    faction: input.faction,
    phase: 'shop',
    round: 1,
    seals: rules.startingSeals + bonus('seals') * META_RULES.bonuses.seals.perRank,
    lives: startingLives(ctx, input.mode ?? 'classic'),
    ...(input.mode === 'bastion' ? { bastion: { hp: 1 } } : {}),
    wins: 0,
    losses: 0,
    relics: [],
    plots: [
      {
        uid: 'P-0',
        plotId: STARTING_PLOT,
        origin,
        rotation: 0,
      },
    ],
    buildings: starters,
    reserve: [],
    reserveSlots: rules.reserveSlots + bonus('reserve') * META_RULES.bonuses.reserve.perRank,
    shop: [],
    rerolls: 0,
    shopRolls: 0,
    rebirthUsed: false,
    nextUid: starters.length + 1,
    relicChoices: [],
    history: [],
    damageByBuilding: {},
    outcome: null,
    ...EVENT_DEFAULTS,
  }
  return roll(state, ctx, false)
}

/** Coût de la prochaine relance, relances gratuites d'événement comprises. */
export function nextRerollCost(state: RunState, ctx: RunContext): number {
  return state.freeRerolls > 0 ? 0 : rerollCost(rulesOf(ctx), state.rerolls, state.relics)
}

export function reroll(state: RunState, ctx: RunContext): RunOutcome {
  if (state.phase !== 'shop') return fail('wrongPhase')
  // Une relance gratuite d'événement ne fait pas monter le prix des suivantes.
  if (state.freeRerolls > 0) {
    return done(roll({ ...state, freeRerolls: state.freeRerolls - 1 }, ctx, true))
  }
  const cost = rerollCost(rulesOf(ctx), state.rerolls, state.relics)
  if (state.seals < cost) return fail('notEnoughSeals')
  return done(roll({ ...state, seals: state.seals - cost, rerolls: state.rerolls + 1 }, ctx, true))
}

/** Épingle (réserve l'offre pour la manche suivante) ou désépingle. */
export function togglePin(state: RunState, ctx: RunContext, index: number): RunOutcome {
  const offer = state.shop[index]
  if (!offer || offer.sold) return fail('soldOut')
  if (offer.gift) return fail('unknown')
  const cost = rulesOf(ctx).pinCost
  if (!offer.pinned && state.seals < cost) return fail('notEnoughSeals')
  const shop = state.shop.map((o, i) => (i === index ? { ...o, pinned: !o.pinned } : o))
  // Désépingler ne rembourse pas.
  return done({ ...state, shop, seals: offer.pinned ? state.seals : state.seals - cost })
}

function nextUid(state: RunState, prefix: string): [string, RunState] {
  return [`${prefix}-${state.nextUid}`, { ...state, nextUid: state.nextUid + 1 }]
}

function find(state: RunState, uid: string): OwnedBuilding | undefined {
  return state.buildings.find((b) => b.uid === uid) ?? state.reserve.find((b) => b.uid === uid)
}

function withoutBuilding(state: RunState, uid: string): RunState {
  return {
    ...state,
    buildings: state.buildings.filter((b) => b.uid !== uid),
    reserve: state.reserve.filter((b) => b.uid !== uid),
  }
}

function levelUp(state: RunState, targetUid: string, size = 1): RunState {
  const up = <T extends OwnedBuilding>(b: T): T =>
    b.uid === targetUid
      ? { ...b, level: b.level + 1, ...(size > (b.size ?? 1) ? { size } : {}) }
      : b
  return { ...state, buildings: state.buildings.map(up), reserve: state.reserve.map(up) }
}

/** Ajoute (ou déplace) un bâtiment à une destination. `owned.uid` doit déjà être retiré. */
function put(
  state: RunState,
  ctx: RunContext,
  owned: OwnedBuilding,
  dest: Destination,
): RunOutcome {
  const rules = rulesOf(ctx)
  switch (dest.to) {
    case 'board': {
      const error = canPlace(state, ctx, owned.buildingId, dest.origin, dest.rotation, owned.uid)
      if (error) return fail(error)
      const placed: PlacedBuilding = { ...owned, origin: dest.origin, rotation: dest.rotation }
      return done({ ...state, buildings: [...state.buildings, placed] })
    }
    case 'reserve':
      if (state.reserve.length >= state.reserveSlots) return fail('reserveFull')
      return done({
        ...state,
        reserve: [
          ...state.reserve,
          {
            uid: owned.uid,
            buildingId: owned.buildingId,
            level: owned.level,
            ...(owned.size ? { size: owned.size } : {}),
          },
        ],
      })
    case 'merge': {
      const target = find(state, dest.targetUid)
      if (
        !target ||
        target.uid === owned.uid ||
        target.buildingId !== owned.buildingId ||
        target.level !== owned.level ||
        target.level >= rules.maxLevel
      ) {
        return fail('cannotMerge')
      }
      // Un Bosquet fusionné garde la plus grande des deux tailles.
      return done(levelUp(state, target.uid, owned.size))
    }
  }
}

/** Achète l'offre `index` et l'envoie à `dest` (une parcelle va forcément sur le plateau). */
export function buy(
  state: RunState,
  ctx: RunContext,
  index: number,
  dest: Destination,
): RunOutcome {
  if (state.phase !== 'shop') return fail('wrongPhase')
  const offer = state.shop[index]
  if (!offer || offer.sold) return fail('soldOut')
  if (state.seals < offer.price) return fail('notEnoughSeals')
  const shop = state.shop.map((o, i) => (i === index ? { ...o, sold: true, pinned: false } : o))
  const paid = { ...state, shop, seals: state.seals - offer.price }

  if (offer.kind === 'plot') {
    if (dest.to !== 'board') return fail('unknown')
    const error = canPlacePlot(state, ctx, offer.id, dest.origin, dest.rotation)
    if (error) return fail(error)
    const [uid, next] = nextUid(paid, 'P')
    const plot: PlacedPlot = { uid, plotId: offer.id, origin: dest.origin, rotation: dest.rotation }
    return done({ ...next, plots: [...next.plots, plot] })
  }
  const [uid, next] = nextUid(paid, 'A')
  return put(next, ctx, { uid, buildingId: offer.id, level: 1 }, dest)
}

/** Déplace un bâtiment possédé (plateau ou réserve) vers une destination. */
export function move(state: RunState, ctx: RunContext, uid: string, dest: Destination): RunOutcome {
  if (state.phase !== 'shop') return fail('wrongPhase')
  const owned = find(state, uid)
  if (!owned) return fail('unknown')
  if (dest.to === 'reserve' && state.reserve.some((b) => b.uid === uid)) return done(state)
  const rest = withoutBuilding(state, uid)
  const { buildingId, level, size } = owned
  return put(rest, ctx, { uid, buildingId, level, ...(size ? { size } : {}) }, dest)
}

/**
 * Prix de revente : 50 % du prix d'achat par exemplaire fusionné, le prix plein pour un
 * bâtiment de la Couronne posé sur une Royal Domain (`plots` : parcelles de la run).
 */
export function sellValue(
  ctx: RunContext,
  owned: OwnedBuilding | PlacedBuilding,
  plots: readonly PlacedPlot[] = [],
): number {
  const def = buildingOf(ctx, owned.buildingId)
  const full = def.price * owned.level
  if ('origin' in owned && def.faction === 'crown') {
    const cells = buildingCells(ctx, owned).map(key)
    const domain = plots.some((p) => {
      if (!plotHasRunEffect(p.plotId, 'fullResale')) return false
      const own = new Set(footprint(plotOf(ctx, p.plotId).shape, p.origin, p.rotation).map(key))
      return cells.every((c) => own.has(c))
    })
    if (domain) return full
  }
  return Math.floor(full * rulesOf(ctx).sellRatio)
}

export function sell(state: RunState, ctx: RunContext, uid: string): RunOutcome {
  if (state.phase !== 'shop') return fail('wrongPhase')
  const owned = find(state, uid)
  if (!owned) return fail('unknown')
  return done({
    ...withoutBuilding(state, uid),
    seals: state.seals + sellValue(ctx, owned, state.plots),
  })
}

function buildingsOnPlot(state: RunState, ctx: RunContext, plot: PlacedPlot): PlacedBuilding[] {
  const cells = new Set(
    footprint(plotOf(ctx, plot.plotId).shape, plot.origin, plot.rotation).map(key),
  )
  return state.buildings.filter((b) => buildingCells(ctx, b).every((c) => cells.has(key(c))))
}

/**
 * Déplace une parcelle et les bâtiments posés dessus (GDD §2.3). Une parcelle occupée ne
 * pivote pas (supposition : on garderait sinon des bâtiments hors de leur parcelle).
 */
export function movePlot(
  state: RunState,
  ctx: RunContext,
  uid: string,
  origin: Cell,
  rotation: Rotation,
): RunOutcome {
  if (state.phase !== 'shop') return fail('wrongPhase')
  const plot = state.plots.find((p) => p.uid === uid)
  if (!plot) return fail('unknown')
  const carried = buildingsOnPlot(state, ctx, plot)
  if (carried.length > 0 && rotation !== plot.rotation) return fail('plotNotEmpty')
  const error = canPlacePlot(state, ctx, plot.plotId, origin, rotation, uid)
  if (error) return fail(error)
  const dx = origin.x - plot.origin.x
  const dy = origin.y - plot.origin.y
  const carriedIds = new Set(carried.map((b) => b.uid))
  const moved: RunState = {
    ...state,
    plots: state.plots.map((p) => (p.uid === uid ? { ...p, origin, rotation } : p)),
    buildings: state.buildings.map((b) =>
      carriedIds.has(b.uid) ? { ...b, origin: { x: b.origin.x + dx, y: b.origin.y + dy } } : b,
    ),
  }
  // Les bâtiments transportés ne doivent rien chevaucher à l'arrivée.
  const cells = new Set<string>()
  for (const b of moved.buildings) {
    for (const c of buildingCells(ctx, b)) {
      if (cells.has(key(c))) return fail('overlap')
      cells.add(key(c))
    }
  }
  return done(moved)
}

/** Revend une parcelle vide (jamais la Village Square). */
export function sellPlot(state: RunState, ctx: RunContext, uid: string): RunOutcome {
  if (state.phase !== 'shop') return fail('wrongPhase')
  const plot = state.plots.find((p) => p.uid === uid)
  if (!plot) return fail('unknown')
  if (plot.plotId === STARTING_PLOT) return fail('plotLocked')
  if (buildingsOnPlot(state, ctx, plot).length > 0) return fail('plotNotEmpty')
  const value = Math.floor(plotOf(ctx, plot.plotId).price * rulesOf(ctx).sellRatio)
  return done({
    ...state,
    plots: state.plots.filter((p) => p.uid !== uid),
    seals: state.seals + value,
  })
}

export function isElite(rules: RunRules, round: number): boolean {
  return round % rules.eliteEvery === 0
}

/** Le combat de la manche courante est-il une élite (toutes les 3 manches ou par événement) ? */
export function isEliteRound(state: RunState, ctx: RunContext): boolean {
  if (state.bastion) return state.round % rulesOf(ctx).bastion.bossEvery === 0
  return isElite(rulesOf(ctx), state.round) || state.eliteRound === state.round
}

/** Niveau permanent ; une évolution garde le meilleur de ses deux ingrédients. */
function permanentLevel(ctx: RunContext, id: string): number {
  const recipe = ctx.catalog.evolutions?.find((e) => e.id === id)
  return Math.max(...(recipe?.ingredients ?? [id]).map((x) => ctx.meta.levels[x] ?? 1))
}

/** Ce que le joueur envoie au combat : placements, niveaux, reliques, bonus de départ. */
export function playerKingdom(
  state: RunState,
  ctx: RunContext,
): {
  placements: Placement[]
  effects: GlobalEffect[]
  plots: KingdomPlot[]
} {
  const placements = state.buildings.map((b) => ({
    uid: b.uid,
    buildingId: b.buildingId,
    origin: b.origin,
    rotation: b.rotation,
    level: b.level,
    permanentLevel: permanentLevel(ctx, b.buildingId),
    ...(b.size ? { size: b.size } : {}),
  }))
  const effects: GlobalEffect[] = [
    ...relicCombatEffects(state.relics),
    ...buffEffects(state.combatBuffs),
  ]
  for (const r of RESOURCES) {
    const amount = (ctx.meta.bonuses[r] ?? 0) * META_RULES.bonuses[r].perRank
    if (amount > 0) {
      effects.push({ kind: 'combatStart', action: { type: 'gainResource', resource: r, amount } })
    }
  }
  return { placements, effects, plots: kingdomPlots(state, ctx) }
}

/** Parcelles posées, avec leurs cases absolues (effets de parcelle en combat). */
export function kingdomPlots(state: Pick<RunState, 'plots'>, ctx: RunContext): KingdomPlot[] {
  return state.plots.map((p) => ({
    uid: p.uid,
    plotId: p.plotId,
    cells: footprint(plotOf(ctx, p.plotId).shape, p.origin, p.rotation),
  }))
}

export interface FightResult {
  state: RunState
  combat: CombatResult
  opponent: Opponent
  sealsGained: number
  lifeLost: boolean
}

/** Adversaire de la manche courante (le même tant que la manche ne change pas). */
export function opponentFor(state: RunState, ctx: RunContext): Opponent {
  const rules = rulesOf(ctx)
  const elite = isEliteRound(state, ctx)
  // Bastion : une vague ordinaire vient d'une manche plus tôt, un boss de la sienne.
  const shift = state.bastion && !elite ? rules.bastion.foeShift : 0
  const round = Math.max(1, state.round + shift)
  const seed = state.bastion ? deriveSeed(state.seed, 'wave', state.round) : state.seed
  return (
    pickOpponent(
      ctx.catalog.opponents ?? [],
      seed,
      round,
      elite,
      (id) => ctx.catalog.plots.find((p) => p.id === id)?.shape,
    ) ?? generateOpponent(ctx.catalog, rules, seed, round, elite)
  )
}

/** Prochain boss du bastion après la vague courante, connu à l'avance ; rien s'il n'y en a plus. */
export function nextBoss(
  state: RunState,
  ctx: RunContext,
): { round: number; opponent: Opponent } | null {
  if (!state.bastion) return null
  const { bossEvery, waves } = rulesOf(ctx).bastion
  const round = (Math.floor(state.round / bossEvery) + 1) * bossEvery
  return round > waves ? null : { round, opponent: opponentFor({ ...state, round }, ctx) }
}

/** Sceaux gagnés à la fin du combat de la manche, selon l'issue (reliques comprises). */
export function roundIncome(state: RunState, ctx: RunContext): { win: number; loss: number } {
  const rules = rulesOf(ctx)
  const purse = state.relics.filter((r) => RELICS[r]?.run === 'sealAfterCombat').length
  return {
    win: income(rules, state.round, true) + purse,
    loss: income(rules, state.round, false) + purse,
  }
}

/**
 * Joue le combat de la manche et applique son issue (vies, victoires, Sceaux, récompenses).
 * `opponent` remplace l'adversaire généré (simulateurs d'équilibrage, ghosts).
 */
export function fight(
  state: RunState,
  ctx: RunContext,
  defs: DefLookup,
  combatRules?: Partial<CombatRules>,
  opponent: Opponent = opponentFor(state, ctx),
): FightResult {
  if (state.phase !== 'shop') throw new Error('Pas de combat hors de la boutique')
  const rules = rulesOf(ctx)
  const player = playerKingdom(state, ctx)
  const combat = simulateCombat({
    seed: deriveSeed(state.seed, 'combat', state.round),
    defs,
    library: EFFECTS,
    rules: { baseHp: kingdomHp(rules, state.round), ...combatRules },
    a: { ...player, ...(state.bastion ? { hpRatio: state.bastion.hp } : {}) },
    b: { placements: opponent.placements, plots: opponent.plots ?? [] },
  })

  const won = combat.winner === 'A'
  // Au bastion, une égalité ne repousse pas la vague : elle compte comme une chute.
  const draw = combat.winner === 'draw' && !state.bastion
  const rebirth =
    !won && !draw && !state.rebirthUsed && state.relics.some((r) => RELICS[r]?.run === 'rebirth')
  const lifeLost = !won && !draw && !rebirth
  const earned = roundIncome(state, ctx)
  const sealsGained = won ? earned.win : earned.loss

  const damage = { ...state.damageByBuilding }
  const owner = new Map(state.buildings.map((b) => [b.uid, b.buildingId]))
  for (const e of combat.events) {
    if (e.type !== 'hit' || e.side !== 'A') continue
    const id = owner.get(e.uid)
    if (id) damage[id] = (damage[id] ?? 0) + e.hpDamage + e.absorbed
  }

  let next: RunState = {
    ...state,
    wins: state.wins + (won ? 1 : 0),
    losses: state.losses + (lifeLost ? 1 : 0),
    lives: state.lives - (lifeLost ? 1 : 0),
    seals: state.seals + sealsGained,
    rebirthUsed: state.rebirthUsed || rebirth,
    damageByBuilding: damage,
    combatBuffs: state.combatBuffs
      .map((b) => ({ ...b, combats: b.combats - 1 }))
      .filter((b) => b.combats > 0),
    history: [
      ...state.history,
      {
        round: state.round,
        won,
        draw,
        elite: opponent.elite,
        opponentName: opponent.name,
        opponentFaction: opponent.faction,
      },
    ],
  }

  if (state.bastion) next = afterWave(next, ctx, won, combat.final.A)
  else if (next.wins >= rules.winsToWin) next = { ...next, phase: 'over', outcome: 'victory' }
  else if (next.lives <= 0) next = { ...next, phase: 'over', outcome: 'defeat' }
  else if (won && opponent.elite) next = offerRelic(next, ctx)
  else next = startRound(next, ctx)

  return { state: next, combat, opponent, sealsGained, lifeLost }
}

/** Issue d'une vague : PV gardés, repos, puis relique (boss) ou campement. */
function afterWave(
  state: RunState,
  ctx: RunContext,
  won: boolean,
  { hp, maxHp }: { hp: number; maxHp: number },
): RunState {
  const { waves, rest, bossRest, lastStand } = rulesOf(ctx).bastion
  if (state.lives <= 0 || (!won && state.round >= waves)) {
    return { ...state, bastion: { hp: 0 }, phase: 'over', outcome: 'defeat' }
  }
  const boss = isEliteRound(state, ctx)
  const left = won ? Math.min(1, hp / maxHp + (boss ? bossRest : rest)) : lastStand
  const next: RunState = { ...state, bastion: { hp: left } }
  if (state.round >= waves) return { ...next, phase: 'over', outcome: 'victory' }
  return won && boss ? offerRelic(next, ctx) : { ...next, phase: 'camp' }
}

const offerRelic = (state: RunState, ctx: RunContext): RunState => ({
  ...state,
  phase: 'reward',
  relicChoices: relicOffer(state, ctx),
  afterReward: 'nextRound',
})

export type CampChoice = 'repair' | 'relic' | 'seals'

/** Bastion : le seul choix permis entre deux vagues. */
export function camp(state: RunState, ctx: RunContext, choice: CampChoice): RunOutcome {
  if (state.phase !== 'camp' || !state.bastion) return fail('wrongPhase')
  const { repair, seals } = rulesOf(ctx).bastion
  if (choice === 'relic') return done(offerRelic(state, ctx))
  const next =
    choice === 'repair'
      ? { ...state, bastion: { hp: Math.min(1, state.bastion.hp + repair) } }
      : { ...state, seals: state.seals + seals }
  return done(startRound(next, ctx))
}

/** Trois reliques prises en charge, pas encore possédées, selon la rareté de la manche. */
export function relicOffer(state: RunState, ctx: RunContext): string[] {
  const rules = rulesOf(ctx)
  const r = rng(state, 'relics')
  const pool = ctx.catalog.relics.filter(
    (x) => relicSupported(x.id) && !state.relics.includes(x.id),
  )
  const weights = rarityWeights(rules, {
    round: state.round + 3,
    lucky: false,
    earlyLegendaries: false,
  })
  const picks: string[] = []
  let left = [...pool]
  while (picks.length < rules.relicChoices && left.length > 0) {
    const relic = pickByRarity(r, left, weights)
    if (!relic) break
    picks.push(relic.id)
    left = left.filter((x) => x.id !== relic.id)
  }
  return picks
}

export function chooseRelic(state: RunState, ctx: RunContext, id: string | null): RunOutcome {
  if (state.phase !== 'reward') return fail('wrongPhase')
  if (id !== null && !state.relicChoices.includes(id)) return fail('unknown')
  const relics = id === null ? state.relics : [...state.relics, id]
  const next: RunState = { ...state, relics, relicChoices: [] }
  // Relique d'un événement : retour à la boutique de la même manche.
  if (state.afterReward === 'shop') {
    return done({ ...next, phase: 'shop', afterReward: 'nextRound' })
  }
  return done(startRound(next, ctx))
}

/** Bosquet, et bâtiments ou parcelle qui aident sa croissance. */
const GROVE = { id: 'B57', maxSize: 4, faster: 'B60', bigger: 'B101', plot: 'P14' }

/**
 * Les Bosquets posés grandissent d'une case par manche, sur place : une de plus sur une
 * Enchanted Glade, deux fois plus vite au contact d'une Moon Spring, jusqu'à 4 cases (+1 par
 * Elven Gardens adjacent). `steps` : nombre de manches à faire passer (événement).
 */
export function growGroves(state: RunState, ctx: RunContext, steps = 1): RunState {
  if (!state.buildings.some((b) => b.buildingId === GROVE.id)) return state
  const cellsOf = new Map(state.buildings.map((b) => [b.uid, buildingCells(ctx, b)]))
  const plots = kingdomPlots(state, ctx).filter((p) => p.plotId === GROVE.plot)
  const buildings = state.buildings.map((b) => {
    if (b.buildingId !== GROVE.id) return b
    const [own] = cellsOf.get(b.uid) ?? []
    if (!own) return b
    const near = (id: string) =>
      state.buildings.filter(
        (o) =>
          o.buildingId === id &&
          cellsOf.get(o.uid)?.some((c) => Math.abs(c.x - own.x) + Math.abs(c.y - own.y) === 1),
      ).length
    const glade = plots.some((p) => p.cells.some((c) => c.x === own.x && c.y === own.y))
    const step = (glade ? 2 : 1) * (near(GROVE.faster) > 0 ? 2 : 1)
    const size = b.size ?? 1
    const max = Math.max(size, GROVE.maxSize + near(GROVE.bigger))
    return { ...b, size: Math.min(max, size + step * steps) }
  })
  return { ...state, buildings }
}

/** Deux ingrédients posés qui se touchent, et la place du bâtiment évolué. */
export interface RecipePair {
  recipe: string
  a: PlacedBuilding
  b: PlacedBuilding
  /** `null` : pas assez de place, la recette attend. */
  spot: { origin: Cell; rotation: Rotation } | null
}

/** Recettes en place sur le domaine (G-22). Un bâtiment ne sert qu'à une recette à la fois. */
export function recipePairs(state: RunState, ctx: RunContext): RecipePair[] {
  const used = new Set<string>()
  const pairs: RecipePair[] = []
  for (const { id, ingredients } of ctx.catalog.evolutions ?? []) {
    for (const a of state.buildings) {
      if (a.buildingId !== ingredients[0] || used.has(a.uid)) continue
      const cells = buildingCells(ctx, a)
      const b = state.buildings.find(
        (x) =>
          x.buildingId === ingredients[1] &&
          !used.has(x.uid) &&
          buildingCells(ctx, x).some((c) => cells.some((d) => manhattan(c, d) === 1)),
      )
      if (!b) continue
      used.add(a.uid).add(b.uid)
      pairs.push({ recipe: id, a, b, spot: evolutionSpot(state, ctx, id, a, b) })
    }
  }
  return pairs
}

/** La place du bâtiment évolué : celle qui recouvre le plus de cases de ses ingrédients. */
function evolutionSpot(
  state: RunState,
  ctx: RunContext,
  id: string,
  a: PlacedBuilding,
  b: PlacedBuilding,
): RecipePair['spot'] {
  const free = { ...state, buildings: state.buildings.filter((x) => x !== a && x !== b) }
  const old = new Set([...buildingCells(ctx, a), ...buildingCells(ctx, b)].map(key))
  const { shape } = buildingOf(ctx, id)
  let best: RecipePair['spot'] = null
  let most = 0
  for (let y = 0; y < BOARD_HEIGHT; y++) {
    for (let x = 0; x < BOARD_WIDTH; x++) {
      for (const rotation of [0, 1, 2, 3] as const) {
        const origin = { x, y }
        const kept = footprint(shape, origin, rotation).filter((c) => old.has(key(c))).length
        if (kept <= most || canPlace(free, ctx, id, origin, rotation)) continue
        most = kept
        best = { origin, rotation }
      }
    }
  }
  return best
}

/**
 * Après un combat, les recettes en place deviennent leur bâtiment évolué, un niveau au-dessus du
 * meilleur ingrédient : à niveau égal, il ne vaudrait pas mieux que les deux séparés (mesuré).
 */
export function evolve(state: RunState, ctx: RunContext): RunState {
  const rules = rulesOf(ctx)
  let next: RunState = { ...state, evolved: [] }
  for (;;) {
    const pair = recipePairs(next, ctx).find((p) => p.spot)
    if (!pair?.spot) return next
    const { recipe, a, b, spot } = pair
    const [uid, s] = nextUid(next, 'A')
    const level = Math.min(rules.maxLevel, Math.max(a.level, b.level) + 1)
    next = {
      ...s,
      evolved: [...(s.evolved ?? []), recipe],
      buildings: [
        ...s.buildings.filter((x) => x.uid !== a.uid && x.uid !== b.uid),
        { uid, buildingId: recipe, level, ...spot },
      ],
    }
  }
}

/** Ingrédients qui manquent aux recettes dont on possède l'autre moitié. */
export function missingIngredients(state: RunState, ctx: RunContext): string[] {
  const own = new Set([...state.buildings, ...state.reserve].map((b) => b.buildingId))
  return (ctx.catalog.evolutions ?? []).flatMap(({ ingredients: [a, b] }) =>
    own.has(a) === own.has(b) ? [] : [own.has(a) ? b : a],
  )
}

/** Manche suivante : recettes, Bosquets, nouvelle caravane, événement éventuel. */
export function startRound(state: RunState, ctx: RunContext): RunState {
  const rolled = roll(
    {
      ...growGroves(evolve(state, ctx), ctx),
      phase: 'shop',
      round: state.round + 1,
      rerolls: 0,
      shopRolls: 0,
      eventResult: null,
    },
    ctx,
    true,
    true,
  )
  // Pas d'événement au bastion : le campement est déjà un choix entre deux combats.
  if (state.bastion) return rolled
  const event = drawEvent({
    rules: rulesOf(ctx),
    events: ctx.catalog.events ?? [],
    faction: rolled.faction,
    round: rolled.round,
    elite: isElite(rulesOf(ctx), rolled.round),
    lastEventRound: rolled.lastEventRound,
    seen: rolled.seenEvents,
    rng: rng(rolled, 'event'),
  })
  if (!event) return rolled
  return {
    ...rolled,
    phase: 'event',
    event: event.id,
    lastEventRound: rolled.round,
    seenEvents: [...rolled.seenEvents, event.id],
  }
}

/* ------------------------------------------------------------------------ */
/* Événements aléatoires (G-18)                                             */
/* ------------------------------------------------------------------------ */

function eventOf(ctx: RunContext, id: string) {
  const e = ctx.catalog.events?.find((x) => x.id === id)
  if (!e) throw new Error(`Événement inconnu : ${id}`)
  return e
}

/** Bâtiments possédés qui peuvent encore monter de niveau. */
export function levelUpCandidates(state: RunState, ctx: RunContext): OwnedBuilding[] {
  const max = rulesOf(ctx).maxLevel
  return [...state.buildings, ...state.reserve].filter((b) => b.level < max)
}

/** Bâtiments de départ (Ferme et Lumber Camp de la Village Square), protégés des pertes. */
function isStarter(ctx: RunContext, uid: string): boolean {
  return rulesOf(ctx).startingBuildings.some((_, i) => uid === `A-${i + 1}`)
}

/** Le bâtiment le moins cher (prix × niveau), hors bâtiments de départ ; la réserve d'abord. */
export function cheapestBuilding(state: RunState, ctx: RunContext): OwnedBuilding | undefined {
  const value = (b: OwnedBuilding) => buildingOf(ctx, b.buildingId).price * b.level
  let best: OwnedBuilding | undefined
  for (const b of [...state.reserve, ...state.buildings]) {
    if (isStarter(ctx, b.uid)) continue
    if (!best || value(b) < value(best)) best = b
  }
  return best
}

/**
 * Pourquoi ce choix est impossible, ou `null`. Le pire cas compte : un tirage qui peut coûter
 * des Sceaux ou une vie demande de les avoir, et une vie ne se risque pas s'il n'en reste qu'une.
 */
export function eventChoiceBlocked(
  state: RunState,
  ctx: RunContext,
  index: number,
  targetUid?: string,
): RunError | null {
  if (state.phase !== 'event' || !state.event) return 'wrongPhase'
  const choice = eventOf(ctx, state.event).choices[index]
  if (!choice) return 'unknown'
  let seals = 0
  let lives = 0
  const worst = (effects: readonly EventSimpleEffect[]) => ({
    seals: effects.reduce((n, e) => n + (e.type === 'seals' ? e.amount : 0), 0),
    lives: effects.reduce((n, e) => n + (e.type === 'lives' ? e.amount : 0), 0),
  })
  for (const e of choice.effects) {
    if (e.type === 'chance') {
      const a = worst(e.success)
      const b = worst(e.failure)
      seals += Math.min(a.seals, b.seals)
      lives += Math.min(a.lives, b.lives)
    } else {
      const w = worst([e])
      seals += w.seals
      lives += w.lives
    }
  }
  if (state.seals + Math.min(0, seals) < 0) return 'notEnoughSeals'
  if (lives < 0 && state.lives + lives <= 0) return 'notEnoughLives'
  const all = flatEffects(choice.effects)
  if (all.some((e) => e.type === 'loseBuilding') && !cheapestBuilding(state, ctx)) {
    return 'nothingToLose'
  }
  if (
    all.some((e) => e.type === 'grove') &&
    !state.buildings.some((b) => b.buildingId === GROVE.id)
  ) {
    return 'noGrove'
  }
  const candidates = levelUpCandidates(state, ctx)
  if (all.some((e) => e.type === 'levelUp') && candidates.length === 0) return 'cannotLevelUp'
  const choose = all.some((e) => e.type === 'levelUp' && e.mode === 'choose')
  if (choose && targetUid !== undefined && !candidates.some((b) => b.uid === targetUid)) {
    return 'cannotLevelUp'
  }
  return null
}

/** Le choix demande-t-il de désigner un bâtiment (`levelUp:choose`) ? */
export function eventChoiceNeedsTarget(state: RunState, ctx: RunContext, index: number): boolean {
  if (!state.event) return false
  const choice = eventOf(ctx, state.event).choices[index]
  return (
    !!choice && flatEffects(choice.effects).some((e) => e.type === 'levelUp' && e.mode === 'choose')
  )
}

/**
 * Applique le choix `index` de l'événement en attente. `targetUid` : bâtiment à faire monter
 * de niveau pour `levelUp:choose`. Une relique au choix passe par la phase `reward`, puis la
 * boutique de la même manche reprend.
 */
export function resolveEvent(
  state: RunState,
  ctx: RunContext,
  index: number,
  targetUid?: string,
): RunOutcome {
  const blocked = eventChoiceBlocked(state, ctx, index, targetUid)
  if (blocked) return fail(blocked)
  const eventId = state.event as string
  const choice = eventOf(ctx, eventId).choices[index]
  if (!choice) return fail('unknown')
  if (eventChoiceNeedsTarget(state, ctx, index) && targetUid === undefined) return fail('unknown')

  const r = rng(state, 'event', eventId, index)
  const result: EventResult = {
    eventId,
    choice: index,
    lucky: null,
    gained: [],
    lost: [],
    levelled: [],
  }
  let relic = false
  let s: RunState = { ...state, event: null }

  const apply = (e: EventSimpleEffect) => {
    switch (e.type) {
      case 'seals':
        s = { ...s, seals: Math.max(0, s.seals + e.amount) }
        return
      case 'lives':
        s = { ...s, lives: Math.max(1, s.lives + e.amount) }
        return
      case 'building': {
        const id = 'buildingId' in e ? e.buildingId : giftBuilding(s, ctx, e.rarity, r)
        if (!id) return
        result.gained.push(id)
        const [uid, next] = nextUid(s, 'A')
        s = next
        if (s.reserve.length < s.reserveSlots) {
          s = { ...s, reserve: [...s.reserve, { uid, buildingId: id, level: 1 }] }
        } else {
          // Réserve pleine : le cadeau attend dans la caravane.
          s = { ...s, shop: [...s.shop, gift('building', id)] }
        }
        return
      }
      case 'plot': {
        const pool = plotPool(ctx.catalog, s.faction).filter((p) => p.rarity === e.rarity)
        const plot = pool[r.int(0, pool.length - 1)]
        if (!plot) return
        result.gained.push(plot.id)
        s = { ...s, shop: [...s.shop, gift('plot', plot.id)] }
        return
      }
      case 'relic':
        relic = true
        return
      case 'levelUp': {
        const candidates = levelUpCandidates(s, ctx)
        const target =
          e.mode === 'choose'
            ? candidates.find((b) => b.uid === targetUid)
            : candidates[r.int(0, candidates.length - 1)]
        if (!target) return
        result.levelled.push(target.buildingId)
        s = levelUp(s, target.uid)
        return
      }
      case 'loseBuilding': {
        const lost = cheapestBuilding(s, ctx)
        if (!lost) return
        result.lost.push(lost.buildingId)
        s = withoutBuilding(s, lost.uid)
        return
      }
      case 'combat':
        s = { ...s, combatBuffs: [...s.combatBuffs, { effect: e.effect, combats: e.combats }] }
        return
      case 'reveal':
        s = { ...s, revealRound: s.round }
        return
      case 'discount':
        s = { ...s, discount: { faction: e.faction, amount: e.amount, round: s.round } }
        s = { ...s, shop: applyDiscount(s, ctx, s.shop) }
        return
      case 'freeRerolls':
        s = { ...s, freeRerolls: s.freeRerolls + e.count }
        return
      case 'elite':
        s = { ...s, eliteRound: s.round }
        return
      case 'grove':
        s = growGroves(s, ctx, e.cells)
        return
      case 'modifier':
        // Pas encore pris en charge : ces événements ne sont pas tirés (`eventSupported`).
        return
    }
  }

  for (const e of choice.effects) {
    if (e.type === 'chance') {
      const lucky = r.chance(e.p)
      result.lucky = lucky
      for (const x of lucky ? e.success : e.failure) apply(x)
    } else apply(e)
  }

  s = { ...s, eventResult: result }
  if (relic) {
    const choices = relicOffer(s, ctx)
    if (choices.length > 0) {
      return done({ ...s, phase: 'reward', relicChoices: choices, afterReward: 'shop' })
    }
  }
  return done({ ...s, phase: 'shop' })
}

function gift(kind: Offer['kind'], id: string): Offer {
  return { kind, id, price: 0, pinned: false, sold: false, gift: true }
}

/** Bâtiment offert d'une rareté, parmi ceux que la boutique peut proposer. */
function giftBuilding(
  state: RunState,
  ctx: RunContext,
  rarity: CatalogBuilding['rarity'],
  r: Rng,
): string | undefined {
  const pool = buildingPool(ctx.catalog, state.faction, ctx.meta).filter((b) => b.rarity === rarity)
  return pool[r.int(0, pool.length - 1)]?.id
}

/** Abandon : la run s'arrête comme une défaite. */
export function abandon(state: RunState): RunState {
  return { ...state, phase: 'over', outcome: 'defeat' }
}
