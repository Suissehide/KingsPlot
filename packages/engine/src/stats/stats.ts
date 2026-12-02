import type {
  Action,
  Condition,
  Effect,
  EffectLibrary,
  Selector,
  StatMod,
} from '../effects/types.js'
import { Board, type PlacedFootprint, type Placement } from '../grid/grid.js'
import type { CombatRules } from '../rules.js'
import { type BuildingDef, RESOURCES, type Resource, type ResourceAmount } from '../types.js'

export type DefLookup = (buildingId: string) => BuildingDef

/** Stats effectives d'un bâtiment Actif, une fois position, auras et effets appliqués. */
export interface ActiveStats {
  uid: string
  buildingId: string
  cooldownMs: number
  /** Coûts après réductions ; les entrées à 0 sont retirées. */
  costs: ResourceAmount[]
  attack: AttackStats | null
  /** Actions à chaque déclenchement payé. */
  onTrigger: Action[]
  /** Actions à chaque frappe qui touche. */
  onHit: Action[]
}

export interface AttackStats {
  damageMin: number
  damageMax: number
  damageFlat: number
  damagePct: number
  accuracy: number
  critChance: number
  magic: boolean
  ignoreArmor: boolean
}

/** Tout ce qu'il faut pour initialiser un royaume en combat. */
export interface KingdomSetup {
  board: Board
  maxHp: number
  /** Production totale par seconde, hors régénération de base. */
  production: Record<Resource, number>
  /** Actions de début de combat, dans l'ordre stable des bâtiments. */
  combatStart: { uid: string; action: Action }[]
  /** Bâtiments Actifs, dans l'ordre stable (par position : ligne puis colonne). */
  actives: ActiveStats[]
}

function byPosition(a: PlacedFootprint, b: PlacedFootprint): number {
  return a.origin.y - b.origin.y || a.origin.x - b.origin.x || (a.uid < b.uid ? -1 : 1)
}

function select(board: Board, uid: string, sel: Selector, defOf: DefLookup): PlacedFootprint[] {
  const pool =
    sel.area === 'adjacent'
      ? board.adjacent(uid)
      : sel.area === 'radius'
        ? board.withinRadius(uid, sel.radius ?? 1)
        : sel.area === 'sameRow'
          ? board.sameRow(uid)
          : sel.area === 'sameColumn'
            ? board.sameColumn(uid)
            : board.items.filter((o) => o.uid !== uid)
  return pool.filter((o) => {
    if (sel.buildingId !== undefined && o.buildingId !== sel.buildingId) return false
    if (sel.tag !== undefined && !defOf(o.buildingId).tags.includes(sel.tag)) return false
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
function scale(
  board: Board,
  uid: string,
  e: { when?: Condition; per?: Selector; max?: number },
  defOf: DefLookup,
): number {
  if (!holds(board, uid, e.when)) return 0
  if (e.per === undefined) return 1
  const n = select(board, uid, e.per, defOf).length
  return e.max === undefined ? n : Math.min(n, e.max)
}

function scaleAction(action: Action, k: number): Action {
  return { ...action, amount: action.amount * k }
}

interface ModAccumulator {
  damageFlat: number
  damagePct: number
  cooldownPct: number
  accuracy: number
  critChance: number
  costReduction: Record<Resource, number>
}

function emptyMods(): ModAccumulator {
  return {
    damageFlat: 0,
    damagePct: 0,
    cooldownPct: 0,
    accuracy: 0,
    critChance: 0,
    costReduction: { food: 0, gold: 0, wood: 0, stone: 0 },
  }
}

function addMod(acc: ModAccumulator, mod: StatMod, k: number): void {
  if (mod.stat === 'costReduction') acc.costReduction[mod.resource] += mod.value * k
  else acc[mod.stat] += mod.value * k
}

/** Effets d'un bâtiment ; lève une erreur s'il n'est pas encore pris en charge. */
export function effectsOf(buildingId: string, library: EffectLibrary): readonly Effect[] {
  const effects = library[buildingId]
  if (effects === undefined) {
    throw new Error(`Bâtiment ${buildingId} non pris en charge par la bibliothèque d'effets`)
  }
  return effects
}

/**
 * Calcule les stats effectives d'un royaume : PV max, production, actions de début de combat
 * et stats de chaque bâtiment Actif selon sa position et les auras.
 */
export function computeKingdom(
  placements: readonly Placement[],
  defOf: DefLookup,
  library: EffectLibrary,
  rules: CombatRules,
): KingdomSetup {
  const board = Board.create(placements, (id) => defOf(id).shape)
  const ordered = [...board.items].sort(byPosition)

  const mods = new Map<string, ModAccumulator>(ordered.map((p) => [p.uid, emptyMods()]))
  const production: Record<Resource, number> = { food: 0, gold: 0, wood: 0, stone: 0 }
  const combatStart: KingdomSetup['combatStart'] = []
  const extra = new Map<
    string,
    { onTrigger: Action[]; onHit: Action[]; magic: boolean; ignoreArmor: boolean }
  >(ordered.map((p) => [p.uid, { onTrigger: [], onHit: [], magic: false, ignoreArmor: false }]))
  let maxHp = rules.baseHp

  // 1. Stats génériques du tableur et effets de chaque source.
  for (const p of ordered) {
    const def = defOf(p.buildingId)
    const self = need(extra, p.uid)
    maxHp += def.maxHp ?? 0
    for (const rate of def.production) production[rate.resource] += rate.perSecond
    if (def.trigger === 'combatStart' && def.armor) {
      combatStart.push({ uid: p.uid, action: { type: 'gainArmor', amount: def.armor } })
    }

    for (const e of effectsOf(p.buildingId, library)) {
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
        case 'maxHp':
          maxHp += e.value * scale(board, p.uid, e, defOf)
          break
        case 'production':
          production[e.resource] += e.perSecond * scale(board, p.uid, e, defOf)
          break
        case 'combatStart': {
          const k = scale(board, p.uid, e, defOf)
          if (k > 0) combatStart.push({ uid: p.uid, action: scaleAction(e.action, k) })
          break
        }
        case 'onTrigger':
          self.onTrigger.push(e.action)
          break
        case 'onHit':
          self.onHit.push(e.action)
          break
        case 'damageType':
          if (e.magic) self.magic = true
          if (e.ignoreArmor) self.ignoreArmor = true
          break
      }
    }
  }

  // 2. Stats effectives des bâtiments Actifs.
  const actives: ActiveStats[] = []
  for (const p of ordered) {
    const def = defOf(p.buildingId)
    if (def.trigger !== 'active') continue
    if (def.cooldown === null || def.cooldown <= 0) {
      throw new Error(`Bâtiment Actif ${def.id} sans cooldown`)
    }
    const m = need(mods, p.uid)
    const x = need(extra, p.uid)
    const factor = Math.max(rules.minCooldownFactor, 1 + m.cooldownPct)
    const costs = def.costs
      .map((c) => ({
        resource: c.resource,
        amount: Math.max(0, c.amount - m.costReduction[c.resource]),
      }))
      .filter((c) => c.amount > 0)

    const hasDamage = def.damageMax !== null && def.damageMax > 0
    const attack: AttackStats | null = hasDamage
      ? {
          damageMin: def.damageMin ?? def.damageMax ?? 0,
          damageMax: def.damageMax ?? 0,
          damageFlat: m.damageFlat,
          damagePct: m.damagePct,
          accuracy: (def.accuracy ?? 1) + m.accuracy,
          critChance: (def.critChance ?? 0) + m.critChance,
          magic: x.magic,
          ignoreArmor: x.ignoreArmor,
        }
      : null

    // Soin et Armure du tableur : à chaque frappe pour un attaquant, sinon à chaque déclenchement.
    const generic: Action[] = []
    if (def.heal) generic.push({ type: 'heal', amount: def.heal })
    if (def.armor) generic.push({ type: 'gainArmor', amount: def.armor })

    actives.push({
      uid: p.uid,
      buildingId: p.buildingId,
      cooldownMs: Math.round(def.cooldown * 1000 * factor),
      costs,
      attack,
      onTrigger: hasDamage ? [...x.onTrigger] : [...generic, ...x.onTrigger],
      onHit: hasDamage ? [...generic, ...x.onHit] : [...x.onHit],
    })
  }

  for (const r of RESOURCES) production[r] = round6(production[r])
  return { board, maxHp, production, combatStart, actives }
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
