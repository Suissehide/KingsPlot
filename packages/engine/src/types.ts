/**
 * Types d'entrée du moteur. `BuildingDef` est le contrat attendu de `@kingsplot/data` :
 * les stats génériques lues dans le tableur, sans logique. Les effets spécifiques
 * (colonne « Effet ») vivent dans la bibliothèque `effects/`.
 */

export const RESOURCES = ['food', 'gold', 'wood', 'stone'] as const
export type Resource = (typeof RESOURCES)[number]

export const TAGS = [
  'military',
  'defense',
  'siege',
  'holy',
  'arcane',
  'nature',
  'dark',
  'economy',
  'commerce',
  'food',
  'housing',
] as const
export type Tag = (typeof TAGS)[number]

export type Trigger = 'active' | 'passive' | 'combatStart' | 'production' | 'roundEnd'

export type ShapeId = '1x1' | '2x1' | '1x2' | '3x1' | '1x3' | '2x2' | '3x2' | '3x3' | 'L'

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary'

export type Faction = 'neutral' | 'crown' | 'dwarves' | 'elves' | 'necropolis'

export interface ResourceAmount {
  resource: Resource
  amount: number
}

export interface ResourceRate {
  resource: Resource
  perSecond: number
}

/**
 * Un bâtiment tel que compilé depuis le tableur (onglet Bâtiments), sous-ensemble structurel
 * du type `Building` de `@kingsplot/data` : un `Building` s'y passe tel quel.
 */
export interface BuildingDef {
  id: string
  name: string
  shape: ShapeId
  rarity: Rarity
  faction: Faction
  tags: readonly Tag[]
  trigger: Trigger
  /** Coût par déclenchement (Ressource 1 + Ressource 2), 0 à 2 entrées. */
  costs: readonly ResourceAmount[]
  /** Secondes. */
  cooldown: number | null
  damageMin: number | null
  damageMax: number | null
  /** 0..1 */
  accuracy: number | null
  /** 0..1 */
  critChance: number | null
  heal: number | null
  armor: number | null
  maxHp: number | null
  /** Production fixe (taux non conditionnels). Les bonus conditionnels sont des effets. */
  production: readonly ResourceRate[]
}
