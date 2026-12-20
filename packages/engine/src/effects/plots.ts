import type { Resource, Tag } from '../types.js'
import { TOWERS } from './library.js'
import type { GlobalEffect, StatMod, Status } from './types.js'

/**
 * Bâtiments d'une parcelle visés par un effet : tous ceux qui sont entièrement posés dessus,
 * filtrés par tag ou par ID (« Sacré : … », « Tours : … »).
 */
export interface PlotFilter {
  anyTag?: readonly Tag[]
  buildingIds?: readonly string[]
}

/**
 * Effet d'une parcelle (onglet Terrains du tableur, GDD §2.3). Un bâtiment ne reçoit le bonus
 * que s'il est entièrement posé sur la parcelle.
 */
export type PlotEffect =
  /** Stats du tableur des bâtiments visés × (1 + value) : dégâts, soin, Armure, PV, production. */
  | { kind: 'power'; value: number; filter?: PlotFilter }
  /** Modificateur de stat des bâtiments visés. */
  | { kind: 'mod'; mod: StatMod; filter?: PlotFilter }
  /** Production d'une ressource des bâtiments visés, en pourcentage. */
  | { kind: 'productionPct'; resource: Resource; value: number; filter?: PlotFilter }
  /** Soins des bâtiments visés, en pourcentage. */
  | { kind: 'healPct'; value: number; filter?: PlotFilter }
  /** Coût en plus à chaque déclenchement des bâtiments Actifs visés. */
  | { kind: 'extraCost'; resource: Resource; amount: number; filter?: PlotFilter }
  /** Chaque application de ce statut par les bâtiments visés pose des charges en plus. */
  | { kind: 'statusBonus'; status: Status; amount: number; filter?: PlotFilter }
  /** Effet du royaume, une fois par bâtiment visé. */
  | { kind: 'perBuilding'; effect: GlobalEffect; filter?: PlotFilter }
  /** Effet du royaume, une fois par case de la parcelle laissée vide. */
  | { kind: 'perEmptyCell'; effect: GlobalEffect }
  /** Effet du royaume, une fois, quoi qu'il y ait dessus. */
  | { kind: 'flat'; effect: GlobalEffect }
  /** Les bâtiments posés sur la parcelle comptent comme adjacents entre eux. */
  | { kind: 'linkAdjacent' }

/** Effets de run des parcelles (gérés par `run/`, sans rôle en combat). */
export type PlotRunEffect =
  /** Les bâtiments de cette faction posés dessus se revendent à leur prix plein. */
  | { kind: 'fullResale'; faction: 'crown' }
  /** La parcelle doit toucher la rangée du bas. */
  | { kind: 'mustTouchBottomRow' }

export interface PlotDef {
  combat?: readonly PlotEffect[]
  run?: readonly PlotRunEffect[]
}

const perSecond = (resource: Resource, value: number): GlobalEffect => ({
  kind: 'production',
  resource,
  perSecond: value,
})

/**
 * Parcelles par ID du tableur. Une parcelle absente n'a pas d'effet (Meadow, Pasture, Lane,
 * Croft, Commons, Village Square : « Aucun bonus »).
 */
export const PLOTS: Readonly<Record<string, PlotDef>> = {
  // Dirt Road — « Les bâtiments posés sur la même route comptent comme adjacents entre eux. »
  P02: { combat: [{ kind: 'linkAdjacent' }] },
  // Fertile Field — « Nourriture : production +50 %. »
  P03: { combat: [{ kind: 'productionPct', resource: 'food', value: 0.5 }] },
  // Stone Quarry — « +0,2 Pierre/s. Défense : +3 Armure au début du combat. »
  P04: {
    combat: [
      { kind: 'flat', effect: perSecond('stone', 0.2) },
      {
        kind: 'perBuilding',
        filter: { anyTag: ['defense'] },
        effect: { kind: 'combatStart', action: { type: 'gainArmor', amount: 3 } },
      },
    ],
  },
  // Cursed Bog — « Effet +30 %, mais chaque bâtiment coûte 3 PV max au début du combat. »
  P05: {
    combat: [
      { kind: 'power', value: 0.3 },
      { kind: 'perBuilding', effect: { kind: 'maxHp', value: -3 } },
    ],
  },
  // Market Square — « Commerce : +0,1 Or/s par bâtiment. »
  P06: {
    combat: [
      { kind: 'perBuilding', filter: { anyTag: ['commerce'] }, effect: perSecond('gold', 0.1) },
    ],
  },
  // Holy Ground — « Sacré : soins +25 %. »
  P07: { combat: [{ kind: 'healPct', value: 0.25, filter: { anyTag: ['holy'] } }] },
  // Riverside — « Économie et Nourriture : effet +50 %. »
  P08: { combat: [{ kind: 'power', value: 0.5, filter: { anyTag: ['economy', 'food'] } }] },
  // Hill — « Tours : +2 dégâts. »
  P09: {
    combat: [
      { kind: 'mod', mod: { stat: 'damageFlat', value: 2 }, filter: { buildingIds: TOWERS } },
    ],
  },
  // Training Field — « Militaire : −10 % de cooldown, mais +1 Nourriture consommée par frappe. »
  P10: {
    combat: [
      {
        kind: 'mod',
        mod: { stat: 'cooldownPct', value: -0.1 },
        filter: { anyTag: ['military'] },
      },
      { kind: 'extraCost', resource: 'food', amount: 1, filter: { anyTag: ['military'] } },
    ],
  },
  // Ley Line — « Arcane : −20 % de cooldown. »
  P11: {
    combat: [
      { kind: 'mod', mod: { stat: 'cooldownPct', value: -0.2 }, filter: { anyTag: ['arcane'] } },
    ],
  },
  // Fortified Mound — « +5 PV max au royaume par bâtiment posé dessus. »
  P12: { combat: [{ kind: 'perBuilding', effect: { kind: 'maxHp', value: 5 } }] },
  // Royal Plaza — « Début de combat : +1 Moral global par bâtiment posé dessus. »
  P13: {
    combat: [
      {
        kind: 'perBuilding',
        effect: {
          kind: 'combatStart',
          action: { type: 'applyStatus', status: 'morale', amount: 1, target: 'self' },
        },
      },
    ],
  },
  // Enchanted Glade (P14) — « Nature : les Bosquets dessus grandissent d'une case de plus par
  // manche. » La croissance des Bosquets n'existe pas encore : aucun effet pour l'instant.
  // Deep Vein — « Doit toucher la rangée du bas. Économie : +0,1 Or/s par bâtiment. »
  P15: {
    combat: [
      { kind: 'perBuilding', filter: { anyTag: ['economy'] }, effect: perSecond('gold', 0.1) },
    ],
    run: [{ kind: 'mustTouchBottomRow' }],
  },
  // Royal Domain — « Les bâtiments de la Couronne posés dessus se revendent à leur prix plein. »
  P16: { run: [{ kind: 'fullResale', faction: 'crown' }] },
  // Corrupted Earth — « Ténèbres : chaque Peste appliquée ajoute 1 charge de plus. »
  P17: {
    combat: [{ kind: 'statusBonus', status: 'plague', amount: 1, filter: { anyTag: ['dark'] } }],
  },
  // Woodland — « +0,1 Bois/s par case laissée vide sur la parcelle. »
  P18: { combat: [{ kind: 'perEmptyCell', effect: perSecond('wood', 0.1) }] },
}

/** La parcelle a-t-elle cet effet de run ? */
export function plotHasRunEffect(plotId: string, kind: PlotRunEffect['kind']): boolean {
  return PLOTS[plotId]?.run?.some((e) => e.kind === kind) ?? false
}
