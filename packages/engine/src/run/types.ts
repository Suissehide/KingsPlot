import type { Cell, Rotation } from '../grid/grid.js'
import type { BuildingDef, Faction, Rarity, ShapeId } from '../types.js'

/** Déblocage d'un bâtiment (colonne « Déblocage » du tableur). */
export type Unlock = 'start' | 'renown' | 'kingdom'

/** Un bâtiment du catalogue, avec ce que la run doit savoir en plus du combat. */
export interface CatalogBuilding extends BuildingDef {
  price: number
  unlock: Unlock
}

export interface CatalogPlot {
  id: string
  name: string
  price: number
  shape: ShapeId
  rarity: Rarity
  faction: Faction | 'any'
}

export interface CatalogRelic {
  id: string
  name: string
  rarity: Rarity
  source: string
}

/** Contenu passé à la run (compilé par `@kingsplot/data`). */
export interface RunCatalog {
  buildings: readonly CatalogBuilding[]
  plots: readonly CatalogPlot[]
  relics: readonly CatalogRelic[]
}

export type PlayableFaction = Exclude<Faction, 'neutral'>
export const PLAYABLE_FACTIONS: readonly PlayableFaction[] = [
  'crown',
  'dwarves',
  'elves',
  'necropolis',
]

/** Un bâtiment possédé, en réserve ou posé. */
export interface OwnedBuilding {
  uid: string
  buildingId: string
  /** Niveau de fusion, 1 à 3. */
  level: number
}

export interface PlacedBuilding extends OwnedBuilding {
  origin: Cell
  rotation: Rotation
}

export interface PlacedPlot {
  uid: string
  plotId: string
  origin: Cell
  rotation: Rotation
}

export interface Offer {
  kind: 'building' | 'plot'
  id: string
  price: number
  pinned: boolean
  sold: boolean
}

export type RunPhase = 'shop' | 'reward' | 'over'

export interface RoundRecord {
  round: number
  won: boolean
  draw: boolean
  elite: boolean
  opponentName: string
  opponentFaction: PlayableFaction
}

/** État sérialisable d'une run (sauvegardé tel quel). */
export interface RunState {
  version: 1
  seed: number
  faction: PlayableFaction
  phase: RunPhase
  round: number
  seals: number
  lives: number
  wins: number
  losses: number
  relics: string[]
  plots: PlacedPlot[]
  buildings: PlacedBuilding[]
  reserve: OwnedBuilding[]
  reserveSlots: number
  shop: Offer[]
  /** Relances payées pendant la manche. */
  rerolls: number
  /** Tirages de boutique faits pendant la manche (sert de graine). */
  shopRolls: number
  rebirthUsed: boolean
  nextUid: number
  /** Reliques proposées après une victoire d'élite. */
  relicChoices: string[]
  history: RoundRecord[]
  /** Dégâts infligés par bâtiment sur toute la run (bilan de fin). */
  damageByBuilding: Record<string, number>
  /** Résultat final, quand `phase` vaut `over`. */
  outcome: 'victory' | 'defeat' | null
}

/** Ce que la méta apporte à une nouvelle run. */
export interface RunMeta {
  /** Bâtiments achetés avec la Renommée. */
  unlockedBuildings: readonly string[]
  /** Royaumes débloqués (la Couronne l'est d'office). */
  unlockedFactions: readonly PlayableFaction[]
  /** Niveaux permanents par bâtiment (1 par défaut). */
  levels: Readonly<Record<string, number>>
  /** Rangs des bonus permanents. */
  bonuses: Readonly<Record<string, number>>
}
