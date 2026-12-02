import { z } from 'zod'

/**
 * Enumérations du contenu. Le tableur est rédigé en français ; les données
 * compilées utilisent des identifiants anglais (cf. CLAUDE.md). Chaque table
 * `*FromSheet` traduit la valeur du tableur vers l'identifiant de code : une
 * valeur absente de la table est une erreur de compilation.
 */

export const resources = ['food', 'gold', 'wood', 'stone'] as const
export const Resource = z.enum(resources)
export type Resource = z.infer<typeof Resource>
export const resourceFromSheet: Record<string, Resource> = {
  Nourriture: 'food',
  Or: 'gold',
  Bois: 'wood',
  Pierre: 'stone',
}

export const rarities = ['common', 'rare', 'epic', 'legendary'] as const
export const Rarity = z.enum(rarities)
export type Rarity = z.infer<typeof Rarity>
export const rarityFromSheet: Record<string, Rarity> = {
  Commun: 'common',
  Rare: 'rare',
  Épique: 'epic',
  Légendaire: 'legendary',
}

export const factions = ['neutral', 'crown', 'dwarves', 'elves', 'necropolis'] as const
export const Faction = z.enum(factions)
export type Faction = z.infer<typeof Faction>
export const factionFromSheet: Record<string, Faction> = {
  Neutre: 'neutral',
  Couronne: 'crown',
  Nains: 'dwarves',
  Elfes: 'elves',
  Nécropole: 'necropolis',
}

/** Faction d'une parcelle : « Toutes » = disponible pour tous les royaumes. */
export const PlotFaction = z.enum(['any', 'crown', 'dwarves', 'elves', 'necropolis'])
export type PlotFaction = z.infer<typeof PlotFaction>
export const plotFactionFromSheet: Record<string, PlotFaction> = {
  Toutes: 'any',
  Couronne: 'crown',
  Nains: 'dwarves',
  Elfes: 'elves',
  Nécropole: 'necropolis',
}

export const tags = [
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
export const Tag = z.enum(tags)
export type Tag = z.infer<typeof Tag>
export const tagFromSheet: Record<string, Tag> = {
  Militaire: 'military',
  Défense: 'defense',
  Siège: 'siege',
  Sacré: 'holy',
  Arcane: 'arcane',
  Nature: 'nature',
  Ténèbres: 'dark',
  Économie: 'economy',
  Commerce: 'commerce',
  Nourriture: 'food',
  Habitat: 'housing',
}

export const triggers = ['active', 'passive', 'combatStart', 'production', 'roundEnd'] as const
export const Trigger = z.enum(triggers)
export type Trigger = z.infer<typeof Trigger>
export const triggerFromSheet: Record<string, Trigger> = {
  Actif: 'active',
  Passif: 'passive',
  'Début de combat': 'combatStart',
  Production: 'production',
  'Fin de manche': 'roundEnd',
}

export const unlocks = ['start', 'renown', 'kingdom'] as const
export const Unlock = z.enum(unlocks)
export type Unlock = z.infer<typeof Unlock>
export const unlockFromSheet: Record<string, Unlock> = {
  Départ: 'start',
  Renommée: 'renown',
  'Royaume à débloquer': 'kingdom',
}

/** Colonne « Affecte » des aménagements : un tag, ou « Tous ». */
export const DecorTarget = z.enum([...tags, 'all'])
export type DecorTarget = z.infer<typeof DecorTarget>
export const decorTargetFromSheet: Record<string, DecorTarget> = { ...tagFromSheet, Tous: 'all' }

export const RelicSource = z.enum(['shop', 'elite', 'boss', 'event', 'finalBoss'])
export type RelicSource = z.infer<typeof RelicSource>
export const relicSourceFromSheet: Record<string, RelicSource> = {
  Boutique: 'shop',
  Élite: 'elite',
  Boss: 'boss',
  Événement: 'event',
  'Boss final': 'finalBoss',
}

export const RelicCategory = z.enum(['economy', 'combat', 'placement', 'tags', 'meta'])
export type RelicCategory = z.infer<typeof RelicCategory>
export const relicCategoryFromSheet: Record<string, RelicCategory> = {
  Économie: 'economy',
  Combat: 'combat',
  Placement: 'placement',
  Tags: 'tags',
  Méta: 'meta',
}

/**
 * Formes, notées largeur × hauteur. Les cellules sont données en (x, y),
 * y vers le bas, avant rotation.
 * - `L` : 3 cases (carré 2×2 privé d'un coin). Le tableur ne le précise que
 *   pour la parcelle Hill (« Cases » = 3) ; on l'applique aussi aux bâtiments.
 * - `3x3` n'existe que pour les parcelles (Royal Plaza).
 */
export const shapeCells = {
  '1x1': [[0, 0]],
  '2x1': [
    [0, 0],
    [1, 0],
  ],
  '1x2': [
    [0, 0],
    [0, 1],
  ],
  '3x1': [
    [0, 0],
    [1, 0],
    [2, 0],
  ],
  '1x3': [
    [0, 0],
    [0, 1],
    [0, 2],
  ],
  '2x2': [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ],
  '3x2': [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  '3x3': [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1],
    [0, 2],
    [1, 2],
    [2, 2],
  ],
  L: [
    [0, 0],
    [0, 1],
    [1, 1],
  ],
} as const satisfies Record<string, readonly (readonly [number, number])[]>

export const BuildingShape = z.enum(['1x1', '2x1', '1x2', '3x1', '1x3', '2x2', '3x2', 'L'])
export type BuildingShape = z.infer<typeof BuildingShape>
export const PlotShape = z.enum(['1x1', '2x1', '1x2', '3x1', '1x3', '2x2', '3x2', '3x3', 'L'])
export type PlotShape = z.infer<typeof PlotShape>
