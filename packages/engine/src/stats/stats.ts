import { PLOTS, type PlotEffect, type PlotFilter } from '../effects/plots.js'
import {
  type Action,
  type Condition,
  type Effect,
  type EffectLibrary,
  type GlobalEffect,
  type KingdomMod,
  type Scaling,
  type Selector,
  STATUSES,
  type StatMod,
  type Status,
} from '../effects/types.js'
import { Board, type Cell, footprint, type PlacedFootprint, type Placement } from '../grid/grid.js'
import type { CombatRules } from '../rules.js'
import {
  type BuildingDef,
  RESOURCES,
  type Resource,
  type ResourceAmount,
  type Tag,
} from '../types.js'

export type DefLookup = (buildingId: string) => BuildingDef

/**
 * Action prête pour le combat : montants mis à l'échelle, sélecteurs résolus en `uids` (les
 * positions ne changent pas pendant un combat).
 */
export type RuntimeAction =
  | Exclude<Action, { type: 'empower' | 'triggerBuildings' | 'chance' }>
  | { type: 'empower'; amount: number; uids: readonly string[] }
  | { type: 'triggerBuildings'; uids: readonly string[] }
  | {
      type: 'chance'
      p: number
      success: readonly RuntimeAction[]
      failure: readonly RuntimeAction[]
    }

/** Stats effectives d'un bâtiment Actif, une fois position, auras et effets appliqués. */
export interface ActiveStats {
  uid: string
  buildingId: string
  cooldownMs: number
  /** Coûts après réductions ; les entrées à 0 sont retirées. */
  costs: ResourceAmount[]
  attack: AttackStats | null
  /** Actions à chaque déclenchement payé. */
  onTrigger: RuntimeAction[]
  /** Actions à chaque frappe qui touche. */
  onHit: RuntimeAction[]
  /** Actions à chaque critique. */
  onCrit: RuntimeAction[]
  /** Actions à chaque raté. */
  onMiss: RuntimeAction[]
}

export interface AttackStats {
  damageMin: number
  damageMax: number
  damageFlat: number
  damagePct: number
  magicDamagePct: number
  accuracy: number
  critChance: number
  critMultiplierBonus: number
  missAccuracy: number
  magic: boolean
  magicCanCrit: boolean
  ignoreArmor: boolean
  /** Part de l'Armure ennemie ignorée (0 à 1). */
  armorPierce: number
  ignoreSmoke: boolean
  firstHitCrits: boolean
  critVsStatus: { status: Status; value: number }[]
  damagePerEnemyStatus: { status: Status; value: number }[]
}

/** Défenses et soins du royaume entier. */
export interface KingdomDefense {
  healingPct: number
  incomingDamageFlat: number
  armorBlocksMagic: boolean
  statusResist: Record<Status, number>
  /** Part du cooldown chargée au début du combat. */
  startCharge: number
}

/** Une parcelle posée, avec ses cases absolues sur le plateau. */
export interface KingdomPlot {
  uid: string
  plotId: string
  cells: readonly Cell[]
}

/** Tout ce qu'il faut pour initialiser un royaume en combat. */
export interface KingdomSetup {
  board: Board
  maxHp: number
  /** Production totale par seconde, hors régénération de base. */
  production: Record<Resource, number>
  /** Stock maximal en plus de celui des règles. */
  maxStockBonus: Record<Resource, number>
  defense: KingdomDefense
  /** Actions de début de combat, dans l'ordre stable des bâtiments. */
  combatStart: { uid: string; action: RuntimeAction }[]
  /** Réactions aux critiques ennemis. */
  onEnemyCrit: { uid: string; action: RuntimeAction }[]
  /** Bâtiments Actifs, dans l'ordre stable (par position : ligne puis colonne). */
  actives: ActiveStats[]
}

function byPosition(a: PlacedFootprint, b: PlacedFootprint): number {
  return a.origin.y - b.origin.y || a.origin.x - b.origin.x || (a.uid < b.uid ? -1 : 1)
}

function pool(board: Board, uid: string, sel: Selector): PlacedFootprint[] {
  switch (sel.area) {
    case 'adjacent':
      return board.adjacent(uid)
    case 'radius':
      return board.withinRadius(uid, sel.radius ?? 1)
    case 'sameRow':
      return board.sameRow(uid)
    case 'sameColumn':
      return board.sameColumn(uid)
    case 'above':
      return board.above(uid)
    case 'grid':
      return board.items.filter((o) => o.uid !== uid)
  }
}

function select(board: Board, uid: string, sel: Selector, defOf: DefLookup): PlacedFootprint[] {
  return pool(board, uid, sel).filter((o) => {
    const def = defOf(o.buildingId)
    if (sel.buildingId !== undefined && o.buildingId !== sel.buildingId) return false
    if (sel.buildingIds !== undefined && !sel.buildingIds.includes(o.buildingId)) return false
    if (sel.tag !== undefined && !def.tags.includes(sel.tag)) return false
    if (sel.anyTag !== undefined && !sel.anyTag.some((t) => def.tags.includes(t))) return false
    if (sel.faction !== undefined && def.faction !== sel.faction) return false
    if (sel.notFaction !== undefined && def.faction === sel.notFaction) return false
    if (sel.where !== undefined && !holds(board, o.uid, sel.where)) return false
    return true
  })
}

function holds(board: Board, uid: string, when: Condition | undefined): boolean {
  if (when === undefined) return true
  if (when === 'onEdge') return board.onEdge(uid)
  if (when === 'fullyOnEdge') return board.fullyOnEdge(uid)
  return board.onBottomRow(uid)
}

/** Multiplicateur d'un effet mis à l'échelle (0 si la condition est fausse). */
function scale(board: Board, uid: string, e: Scaling, defOf: DefLookup): number {
  if (!holds(board, uid, e.when)) return 0
  let n = 1
  if (e.per !== undefined) {
    const found = select(board, uid, e.per, defOf)
    n = e.perCell ? found.reduce((sum, o) => sum + (o.size ?? 1), 0) : found.length
  } else if (e.perDistinctTag) {
    const tags = new Set<Tag>()
    for (const o of board.items) for (const t of defOf(o.buildingId).tags) tags.add(t)
    n = tags.size
  }
  if (e.bySize) n *= board.items.find((o) => o.uid === uid)?.size ?? 1
  return e.max === undefined ? n : Math.min(n, e.max)
}

/** Met une action à l'échelle `k` et résout ses sélecteurs depuis la source `uid`. */
function resolve(
  action: Action,
  k: number,
  board: Board,
  uid: string,
  defOf: DefLookup,
): RuntimeAction {
  switch (action.type) {
    case 'empower':
      return {
        type: 'empower',
        amount: action.amount * k,
        uids: select(board, uid, action.target, defOf).map((o) => o.uid),
      }
    case 'triggerBuildings':
      return {
        type: 'triggerBuildings',
        uids: select(board, uid, action.target, defOf).map((o) => o.uid),
      }
    case 'chance':
      return {
        type: 'chance',
        p: action.p,
        success: action.success.map((a) => resolve(a, k, board, uid, defOf)),
        failure: (action.failure ?? []).map((a) => resolve(a, k, board, uid, defOf)),
      }
    default:
      return 'amount' in action ? { ...action, amount: action.amount * k } : action
  }
}

interface ModAccumulator {
  damageFlat: number
  damagePct: number
  magicDamagePct: number
  cooldownPct: number
  accuracy: number
  critChance: number
  critMultiplier: number
  missAccuracy: number
  productionPct: number
  payHighestOnly: number
  magicCanCrit: number
  ignoreSmoke: number
  costReduction: Record<Resource, number>
  costFloor: Record<Resource, number>
}

function emptyMods(): ModAccumulator {
  return {
    damageFlat: 0,
    damagePct: 0,
    magicDamagePct: 0,
    cooldownPct: 0,
    accuracy: 0,
    critChance: 0,
    critMultiplier: 0,
    missAccuracy: 0,
    productionPct: 0,
    payHighestOnly: 0,
    magicCanCrit: 0,
    ignoreSmoke: 0,
    costReduction: { food: 0, gold: 0, wood: 0, stone: 0 },
    costFloor: { food: 0, gold: 0, wood: 0, stone: 0 },
  }
}

function addMod(acc: ModAccumulator, mod: StatMod, k: number): void {
  if (k === 0) return
  if (mod.stat === 'costReduction') {
    acc.costReduction[mod.resource] += mod.value * k
    if (mod.min !== undefined) {
      acc.costFloor[mod.resource] = Math.max(acc.costFloor[mod.resource], mod.min)
    }
  } else acc[mod.stat] += mod.value * k
}

function addKingdomMod(d: KingdomDefense, mod: KingdomMod, k: number): void {
  if (k === 0) return
  if (mod.stat === 'statusResist') {
    d.statusResist[mod.status] = Math.min(1, d.statusResist[mod.status] + mod.value * k)
  } else if (mod.stat === 'armorBlocksMagic') d.armorBlocksMagic = true
  else if (mod.stat === 'startCharge') d.startCharge = Math.min(1, d.startCharge + mod.value * k)
  else d[mod.stat] += mod.value * k
}

/** Effets d'un bâtiment ; lève une erreur s'il n'est pas encore pris en charge. */
export function effectsOf(buildingId: string, library: EffectLibrary): readonly Effect[] {
  const effects = library[buildingId]
  if (effects === undefined) {
    throw new Error(`Bâtiment ${buildingId} non pris en charge par la bibliothèque d'effets`)
  }
  return effects
}

/** Effets répétés par l'écho (Obelisk) : ceux qui modifient des stats en continu. */
const PASSIVE_KINDS = new Set<Effect['kind']>([
  'aura',
  'selfMod',
  'kingdom',
  'maxHp',
  'maxStock',
  'production',
])

interface Extra {
  onTrigger: RuntimeAction[]
  onHit: RuntimeAction[]
  onCrit: RuntimeAction[]
  onMiss: RuntimeAction[]
  magic: boolean
  ignoreArmor: boolean
  armorPierce: number
  firstHitCrits: boolean
  critVsStatus: { status: Status; value: number }[]
  damagePerEnemyStatus: { status: Status; value: number }[]
}

function emptyExtra(): Extra {
  return {
    onTrigger: [],
    onHit: [],
    onCrit: [],
    onMiss: [],
    magic: false,
    ignoreArmor: false,
    armorPierce: 0,
    firstHitCrits: false,
    critVsStatus: [],
    damagePerEnemyStatus: [],
  }
}

/**
 * Calcule les stats effectives d'un royaume : PV max, production, défenses, actions de début
 * de combat et stats de chaque bâtiment Actif selon sa position et les auras.
 */
export function computeKingdom(
  placements: readonly Placement[],
  defOf: DefLookup,
  library: EffectLibrary,
  rules: CombatRules,
  globalEffects: readonly GlobalEffect[] = [],
  plots: readonly KingdomPlot[] = [],
): KingdomSetup {
  const site = plotSite(placements, plots, defOf)
  const board = Board.create(placements, (id) => defOf(id).shape, site.links)
  /** Effets de parcelle qui visent ce bâtiment (il doit être entièrement posé dessus). */
  const plotEffects = (uid: string): PlotEffect[] => site.effects.get(uid) ?? []
  /** Multiplicateur de stats d'un bâtiment : niveau de fusion, niveau permanent, parcelle. */
  const power = (p: Placement) =>
    (1 + rules.levelBonus * ((p.level ?? 1) - 1)) *
    (1 + rules.permanentLevelBonus * ((p.permanentLevel ?? 1) - 1)) *
    plotEffects(p.uid).reduce((k, e) => (e.kind === 'power' ? k * (1 + e.value) : k), 1)
  const ordered = [...board.items].sort(byPosition)

  // 0. Bâtiments inactifs (condition non remplie) et échos.
  const inactive = new Set<string>()
  const echoes = new Map<string, number>()
  for (const p of ordered) {
    for (const e of effectsOf(p.buildingId, library)) {
      if (e.kind === 'requires' && scale(board, p.uid, e, defOf) === 0) inactive.add(p.uid)
    }
  }
  for (const p of ordered) {
    if (inactive.has(p.uid)) continue
    for (const e of effectsOf(p.buildingId, library)) {
      if (e.kind !== 'echo') continue
      for (const t of select(board, p.uid, e.target, defOf)) {
        echoes.set(t.uid, (echoes.get(t.uid) ?? 0) + 1)
      }
    }
  }

  const mods = new Map<string, ModAccumulator>(ordered.map((p) => [p.uid, emptyMods()]))
  const ownProduction = new Map<string, Record<Resource, number>>(
    ordered.map((p) => [p.uid, { food: 0, gold: 0, wood: 0, stone: 0 }]),
  )
  const maxStockBonus: Record<Resource, number> = { food: 0, gold: 0, wood: 0, stone: 0 }
  const globalProduction: Record<Resource, number> = { food: 0, gold: 0, wood: 0, stone: 0 }
  const defense: KingdomDefense = {
    healingPct: 0,
    incomingDamageFlat: 0,
    armorBlocksMagic: false,
    statusResist: Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>,
    startCharge: 0,
  }
  const combatStart: KingdomSetup['combatStart'] = []
  const onEnemyCrit: KingdomSetup['onEnemyCrit'] = []
  const extra = new Map<string, Extra>(ordered.map((p) => [p.uid, emptyExtra()]))
  let maxHp = rules.baseHp

  // 1. Stats génériques du tableur et effets de chaque source.
  for (const p of ordered) {
    if (inactive.has(p.uid)) continue
    const def = defOf(p.buildingId)
    const self = need(extra, p.uid)
    const own = need(ownProduction, p.uid)
    const k = power(p)
    maxHp += Math.round((def.maxHp ?? 0) * k)
    for (const rate of def.production) own[rate.resource] += rate.perSecond * k
    if (def.trigger === 'combatStart' && def.armor) {
      combatStart.push({
        uid: p.uid,
        action: { type: 'gainArmor', amount: Math.round(def.armor * k) },
      })
    }

    const repeat = 1 + (echoes.get(p.uid) ?? 0)
    for (const e of effectsOf(p.buildingId, library)) {
      const times = PASSIVE_KINDS.has(e.kind) ? repeat : 1
      for (let i = 0; i < times; i++) {
        applyEffect(e, p, self, own)
      }
    }
  }

  function applyEffect(
    e: Effect,
    p: PlacedFootprint,
    self: Extra,
    own: Record<Resource, number>,
  ): void {
    switch (e.kind) {
      case 'aura': {
        const k = scale(board, p.uid, e, defOf)
        if (k === 0) break
        for (const t of select(board, p.uid, e.target, defOf)) addMod(need(mods, t.uid), e.mod, k)
        break
      }
      case 'selfMod':
        addMod(need(mods, p.uid), e.mod, scale(board, p.uid, e, defOf))
        break
      case 'kingdom':
        addKingdomMod(defense, e.mod, scale(board, p.uid, e, defOf))
        break
      case 'maxHp':
        maxHp += e.value * scale(board, p.uid, e, defOf)
        break
      case 'maxStock':
        maxStockBonus[e.resource] += e.value * scale(board, p.uid, e, defOf)
        break
      case 'production':
        own[e.resource] += e.perSecond * scale(board, p.uid, e, defOf)
        break
      case 'combatStart':
      case 'onTrigger':
      case 'onHit': {
        const k = scale(board, p.uid, e, defOf)
        if (k === 0) break
        const action = resolve(e.action, k, board, p.uid, defOf)
        if (e.kind === 'combatStart') combatStart.push({ uid: p.uid, action })
        else self[e.kind].push(action)
        break
      }
      case 'onCrit':
      case 'onMiss':
        self[e.kind].push(resolve(e.action, 1, board, p.uid, defOf))
        break
      case 'onEnemyCrit':
        onEnemyCrit.push({ uid: p.uid, action: resolve(e.action, 1, board, p.uid, defOf) })
        break
      case 'damageType':
        if (e.magic) self.magic = true
        if (e.ignoreArmor) self.ignoreArmor = true
        if (e.armorPierce) self.armorPierce = Math.min(1, self.armorPierce + e.armorPierce)
        break
      case 'critVsStatus':
        self.critVsStatus.push({ status: e.status, value: e.value })
        break
      case 'damagePerEnemyStatus':
        self.damagePerEnemyStatus.push({ status: e.status, value: e.value })
        break
      case 'firstHitCrits':
        self.firstHitCrits = true
        break
      case 'requires':
      case 'echo':
        break
    }
  }

  // 1 bis. Effets globaux (reliques, parcelles) : une source virtuelle sans position.
  const virtual: PlacedFootprint = {
    uid: '__kingdom__',
    buildingId: '__kingdom__',
    origin: { x: 0, y: 0 },
    rotation: 0,
    cells: [],
  }
  for (const e of globalEffects) applyEffect(e, virtual, emptyExtra(), globalProduction)

  // 1 ter. Parcelles : bonus des bâtiments posés dessus et effets du royaume.
  const healPct = new Map<string, number>()
  const extraCosts = new Map<string, ResourceAmount[]>()
  const statusBonus = new Map<string, { status: Status; amount: number }[]>()
  /** Effets « par bâtiment », regroupés : un seul effet par parcelle, mis à l'échelle. */
  const perBuilding = new Map<PlotEffect, number>()
  for (const p of ordered) {
    if (inactive.has(p.uid)) continue
    for (const e of plotEffects(p.uid)) {
      switch (e.kind) {
        case 'mod':
          addMod(need(mods, p.uid), e.mod, 1)
          break
        case 'productionPct': {
          const own = need(ownProduction, p.uid)
          own[e.resource] *= 1 + e.value
          break
        }
        case 'healPct':
          healPct.set(p.uid, (healPct.get(p.uid) ?? 0) + e.value)
          break
        case 'extraCost':
          extraCosts.set(p.uid, [
            ...(extraCosts.get(p.uid) ?? []),
            { resource: e.resource, amount: e.amount },
          ])
          break
        case 'statusBonus':
          statusBonus.set(p.uid, [
            ...(statusBonus.get(p.uid) ?? []),
            { status: e.status, amount: e.amount },
          ])
          break
        case 'perBuilding':
          perBuilding.set(e, (perBuilding.get(e) ?? 0) + 1)
          break
        case 'power':
        case 'perEmptyCell':
        case 'flat':
        case 'linkAdjacent':
          break
      }
    }
  }
  for (const [e, count] of perBuilding) {
    if (e.kind !== 'perBuilding') continue
    for (const g of times(e.effect, count)) applyEffect(g, virtual, emptyExtra(), globalProduction)
  }
  for (const plot of plots) {
    const empty = site.emptyCells.get(plot.uid) ?? 0
    for (const e of PLOTS[plot.plotId]?.combat ?? []) {
      const n = e.kind === 'flat' ? 1 : e.kind === 'perEmptyCell' ? empty : 0
      if (n === 0 || (e.kind !== 'flat' && e.kind !== 'perEmptyCell')) continue
      for (const g of times(e.effect, n)) applyEffect(g, virtual, emptyExtra(), globalProduction)
    }
  }
  /** Soins augmentés et charges de statut en plus (Holy Ground, Corrupted Earth). */
  const boost = (uid: string, action: RuntimeAction): RuntimeAction => {
    const heal = healPct.get(uid) ?? 0
    const bonus = statusBonus.get(uid) ?? []
    if (heal === 0 && bonus.length === 0) return action
    const go = (a: RuntimeAction): RuntimeAction => {
      if (a.type === 'heal' && heal !== 0)
        return { ...a, amount: Math.round(a.amount * (1 + heal)) }
      if (a.type === 'applyStatus' && a.target === 'enemy') {
        const extra = bonus
          .filter((b) => b.status === a.status)
          .reduce((sum, b) => sum + b.amount, 0)
        return extra === 0 ? a : { ...a, amount: a.amount + extra }
      }
      if (a.type === 'chance')
        return { ...a, success: a.success.map(go), failure: a.failure.map(go) }
      return a
    }
    return go(action)
  }
  for (const entry of combatStart) entry.action = boost(entry.uid, entry.action)

  // 2. Production (bonus en pourcentage du bâtiment, jamais négative par bâtiment).
  const production: Record<Resource, number> = { ...globalProduction }
  for (const p of ordered) {
    if (inactive.has(p.uid)) continue
    const factor = 1 + need(mods, p.uid).productionPct
    const own = need(ownProduction, p.uid)
    for (const r of RESOURCES) production[r] += Math.max(0, own[r] * factor)
  }

  // 3. Stats effectives des bâtiments Actifs.
  const actives: ActiveStats[] = []
  for (const p of ordered) {
    const def = defOf(p.buildingId)
    if (def.trigger !== 'active' || inactive.has(p.uid)) continue
    if (def.cooldown === null || def.cooldown <= 0) {
      throw new Error(`Bâtiment Actif ${def.id} sans cooldown`)
    }
    const m = need(mods, p.uid)
    const x = need(extra, p.uid)
    const factor = Math.max(rules.minCooldownFactor, 1 + m.cooldownPct)
    // Coûts du tableur, plus ceux des parcelles (Training Field), dans l'ordre du tableur.
    const withPlot: ResourceAmount[] = def.costs.map((c) => ({ ...c }))
    for (const extra of extraCosts.get(p.uid) ?? []) {
      const same = withPlot.find((c) => c.resource === extra.resource)
      if (same) same.amount += extra.amount
      else withPlot.push({ ...extra })
    }
    let costs = withPlot
      .map((c) => ({
        resource: c.resource,
        amount: Math.max(m.costFloor[c.resource], c.amount - m.costReduction[c.resource], 0),
      }))
      .filter((c) => c.amount > 0)
    if (m.payHighestOnly > 0 && costs.length > 1) {
      const highest = costs.reduce((best, c) => (c.amount > best.amount ? c : best))
      costs = [highest]
    }

    const k = power(p)
    const hasDamage = def.damageMax !== null && def.damageMax > 0
    const attack: AttackStats | null = hasDamage
      ? {
          damageMin: Math.round((def.damageMin ?? def.damageMax ?? 0) * k),
          damageMax: Math.round((def.damageMax ?? 0) * k),
          damageFlat: m.damageFlat,
          damagePct: m.damagePct,
          magicDamagePct: m.magicDamagePct,
          accuracy: (def.accuracy ?? 1) + m.accuracy,
          critChance: (def.critChance ?? 0) + m.critChance,
          critMultiplierBonus: m.critMultiplier,
          missAccuracy: m.missAccuracy,
          magic: x.magic,
          magicCanCrit: m.magicCanCrit > 0,
          ignoreArmor: x.ignoreArmor,
          armorPierce: x.armorPierce,
          ignoreSmoke: m.ignoreSmoke > 0,
          firstHitCrits: x.firstHitCrits,
          critVsStatus: x.critVsStatus,
          damagePerEnemyStatus: x.damagePerEnemyStatus,
        }
      : null

    // Soin et Armure du tableur : à chaque frappe pour un attaquant, sinon à chaque déclenchement.
    const generic: RuntimeAction[] = []
    if (def.heal) generic.push({ type: 'heal', amount: Math.round(def.heal * k) })
    if (def.armor) generic.push({ type: 'gainArmor', amount: Math.round(def.armor * k) })

    const b = (a: RuntimeAction) => boost(p.uid, a)
    actives.push({
      uid: p.uid,
      buildingId: p.buildingId,
      cooldownMs: Math.round(def.cooldown * 1000 * factor),
      costs,
      attack,
      onTrigger: (hasDamage ? [...x.onTrigger] : [...generic, ...x.onTrigger]).map(b),
      onHit: (hasDamage ? [...generic, ...x.onHit] : [...x.onHit]).map(b),
      onCrit: x.onCrit.map(b),
      onMiss: x.onMiss.map(b),
    })
  }

  for (const r of RESOURCES) production[r] = round6(production[r])
  return {
    board,
    maxHp,
    production,
    maxStockBonus,
    defense,
    combatStart,
    onEnemyCrit,
    actives,
  }
}

/** L'effet global appliqué `n` fois, regroupé en un seul quand c'est un montant. */
function times(e: GlobalEffect, n: number): GlobalEffect[] {
  if (n <= 0) return []
  switch (e.kind) {
    case 'maxHp':
    case 'maxStock':
      return [{ ...e, value: e.value * n }]
    case 'production':
      return [{ ...e, perSecond: e.perSecond * n }]
    case 'combatStart':
      if ('amount' in e.action)
        return [{ ...e, action: { ...e.action, amount: e.action.amount * n } }]
      return Array.from({ length: n }, () => e)
    default:
      return Array.from({ length: n }, () => e)
  }
}

function matches(filter: PlotFilter | undefined, def: BuildingDef): boolean {
  if (!filter) return true
  if (filter.buildingIds && !filter.buildingIds.includes(def.id)) return false
  if (filter.anyTag && !filter.anyTag.some((t) => def.tags.includes(t))) return false
  return true
}

/** Où est posé chaque bâtiment : effets de parcelle reçus, liens Dirt Road, cases vides. */
export interface PlotSite {
  /** Parcelle sur laquelle le bâtiment est entièrement posé. */
  plotOf: Map<string, KingdomPlot>
  /** Effets de parcelle qui visent chaque bâtiment. */
  effects: Map<string, PlotEffect[]>
  links: [string, string][]
  /** Cases vides par parcelle. */
  emptyCells: Map<string, number>
}

export function plotSite(
  placements: readonly Placement[],
  plots: readonly KingdomPlot[],
  defOf: DefLookup,
): PlotSite {
  const k = (c: Cell) => `${c.x},${c.y}`
  const plotOf = new Map<string, KingdomPlot>()
  const effects = new Map<string, PlotEffect[]>()
  const links: [string, string][] = []
  const emptyCells = new Map<string, number>()
  if (plots.length === 0) return { plotOf, effects, links, emptyCells }
  const cellSets = plots.map((plot) => new Set(plot.cells.map(k)))
  const taken = new Set<string>()
  for (const p of placements) {
    const def = defOf(p.buildingId)
    const cells = footprint(def.shape, p.origin, p.rotation)
    for (const c of cells) taken.add(k(c))
    const i = cellSets.findIndex((set) => cells.every((c) => set.has(k(c))))
    const plot = plots[i]
    if (!plot) continue
    plotOf.set(p.uid, plot)
    const list = (PLOTS[plot.plotId]?.combat ?? []).filter(
      (e) =>
        e.kind !== 'flat' &&
        e.kind !== 'perEmptyCell' &&
        e.kind !== 'linkAdjacent' &&
        matches(e.filter, def),
    )
    if (list.length > 0) effects.set(p.uid, list)
  }
  for (const plot of plots) {
    emptyCells.set(plot.uid, plot.cells.filter((c) => !taken.has(k(c))).length)
    if (!(PLOTS[plot.plotId]?.combat ?? []).some((e) => e.kind === 'linkAdjacent')) continue
    const members = placements.filter((p) => plotOf.get(p.uid) === plot).map((p) => p.uid)
    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) links.push([members[i] ?? '', members[j] ?? ''])
    }
  }
  return { plotOf, effects, links, emptyCells }
}

/** Arrondi à 1e-6 pour neutraliser le bruit des sommes de flottants (0,1 + 0,2…). */
function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6
}

function need<T>(map: ReadonlyMap<string, T>, uid: string): T {
  const value = map.get(uid)
  if (value === undefined) throw new Error(`État interne manquant pour ${uid}`)
  return value
}
