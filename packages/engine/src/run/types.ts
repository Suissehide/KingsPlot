import type { Cell, Rotation } from '../grid/grid.js'
import type { BuildingDef, Faction, Rarity, ShapeId } from '../types.js'
import type { CatalogEvent, CombatBuff } from './events.js'

/** Déblocage d'un bâtiment (colonne « Déblocage » du tableur). */
export type Unlock = 'start' | 'renown' | 'kingdom'

/** Un bâtiment du catalogue, avec ce que la run doit savoir en plus du combat. */
export interface CatalogBuilding extends BuildingDef {
  price: number
  unlock: Unlock
}

/** Bâtiment évolué : il ne s'achète pas, il naît de ses deux ingrédients en contact (G-22). */
export interface CatalogEvolution extends CatalogBuilding {
  ingredients: readonly [string, string]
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
/**
 * Royaume adverse « prêt » (G-17) : enregistré après la boutique dans une run jouée avec les
 * mêmes règles que le joueur (`pnpm --filter @kingsplot/balance opponents`).
 */
export interface OpponentBoard {
  round: number
  faction: PlayableFaction
  /** Au-dessus de la moyenne de sa manche, sans les tout meilleurs (les élites sont tirées parmi ceux-là). */
  strong: boolean
  /** [ID du bâtiment, x, y, rotation, niveau, taille (Bosquets)] */
  placements: readonly (readonly [string, number, number, number, number, number?])[]
  /** [ID de la parcelle, x, y, rotation] : leurs effets s'appliquent en combat. */
  plots?: readonly (readonly [string, number, number, number])[]
}

export interface RunCatalog {
  buildings: readonly CatalogBuilding[]
  /** Recettes (G-22) ; sans elles, rien ne fusionne par contact. */
  evolutions?: readonly CatalogEvolution[]
  plots: readonly CatalogPlot[]
  relics: readonly CatalogRelic[]
  /** Réserve d'adversaires prêts ; sans elle, les adversaires sont générés au hasard. */
  opponents?: readonly OpponentBoard[]
  /** Événements aléatoires (G-18) ; sans eux, la run n'en a pas (simulateurs). */
  events?: readonly CatalogEvent[]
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
  /** Taille d'un Bosquet, en cases (`growGroves`) ; 1 par défaut. */
  size?: number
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
  /** Offert par un événement : gratuit, gardé aux relances jusqu'à ce qu'on le prenne. */
  gift?: boolean
}

/**
 * `event` : un événement attend un choix avant la boutique (G-18).
 * `camp` : au bastion, un choix entre deux vagues (réparer, relique ou Sceaux).
 */
export type RunPhase = 'shop' | 'event' | 'camp' | 'reward' | 'over'

/** `classic` : vies et victoires. `bastion` : tenir des vagues avec un royaume blessé (G-23). */
export type RunMode = 'classic' | 'bastion'

/** Ce qu'un événement résolu a donné, pour l'affichage. */
export interface EventResult {
  eventId: string
  choice: number
  /** Issue du tirage `chance`, `null` s'il n'y en avait pas. */
  lucky: boolean | null
  /** Bâtiments ajoutés (réserve ou caravane), parcelles offertes, bâtiment perdu ou monté. */
  gained: string[]
  lost: string[]
  levelled: string[]
}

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
  version: 2
  seed: number
  faction: PlayableFaction
  /** Présent au bastion seulement : part des PV restants, entre 0 et 1. */
  bastion?: { hp: number }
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
  /** Bâtiments évolués obtenus au dernier changement de manche (absent des vieilles sauvegardes). */
  evolved?: string[]
  /** Reliques proposées après une victoire d'élite. */
  relicChoices: string[]
  history: RoundRecord[]
  /** Dégâts infligés par bâtiment sur toute la run (bilan de fin). */
  damageByBuilding: Record<string, number>
  /** Résultat final, quand `phase` vaut `over`. */
  outcome: 'victory' | 'defeat' | null
  /** Événement en attente d'un choix (phase `event`). */
  event: string | null
  /** Dernière manche qui a eu un événement (0 : aucune). */
  lastEventRound: number
  /** Événements déjà vus pendant la run (pas tirés deux fois). */
  seenEvents: string[]
  /** Dernier événement résolu pendant la manche. */
  eventResult: EventResult | null
  /** Après la relique d'un événement, on revient à la boutique de la même manche. */
  afterReward: 'nextRound' | 'shop'
  /** Bonus et malus de combat gagnés par des événements. */
  combatBuffs: CombatBuff[]
  /** Relances gratuites restantes. */
  freeRerolls: number
  /** Réduction sur les bâtiments d'une faction pendant une manche. */
  discount: { faction: Faction; amount: number; round: number } | null
  /** Manche dont le combat devient une élite. */
  eliteRound: number | null
  /** Manche dont l'adversaire est révélé. */
  revealRound: number | null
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
