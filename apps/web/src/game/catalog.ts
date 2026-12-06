import { type Building, buildings, type Plot, plots, type Relic, relics } from '@kingsplot/data'
import { isSupported, type RunCatalog } from '@kingsplot/engine'

/** Bâtiments que le moteur sait simuler (les autres lèveraient une erreur en combat). */
export const playableBuildings: readonly Building[] = buildings.filter((b) => isSupported(b.id))

const byId = new Map(buildings.map((b) => [b.id, b]))

export function buildingById(id: string): Building {
  const building = byId.get(id)
  if (!building) throw new Error(`Bâtiment inconnu : ${id}`)
  return building
}

export const RESOURCE_LABELS = {
  food: 'Nourriture',
  gold: 'Or',
  wood: 'Bois',
  stone: 'Pierre',
} as const

export const FACTION_LABELS = {
  neutral: 'Neutre',
  crown: 'Couronne',
  dwarves: 'Nains',
  elves: 'Elfes',
  necropolis: 'Nécropole',
} as const

/** Couleur d'une case selon le déclencheur du bâtiment : on lit d'un coup d'œil qui attaque et qui produit. */
export const TRIGGER_COLORS = {
  active: '#a5523f',
  production: '#6f8f3f',
  passive: '#3f6f9f',
  combatStart: '#8a6aa8',
  roundEnd: '#8c7b5a',
} as const

export const TRIGGER_LABELS = {
  active: 'Actif',
  production: 'Production',
  passive: 'Passif',
  combatStart: 'Début de combat',
  roundEnd: 'Fin de manche',
} as const

export const RARITY_LABELS = {
  common: 'Commun',
  rare: 'Rare',
  epic: 'Épique',
  legendary: 'Légendaire',
} as const

/** Contenu de la run (bâtiments, parcelles, reliques) tel que le moteur l'attend. */
export const runCatalog: RunCatalog = { buildings, plots, relics }

const plotById = new Map(plots.map((p) => [p.id, p]))
export function plotDef(id: string): Plot {
  const plot = plotById.get(id)
  if (!plot) throw new Error(`Parcelle inconnue : ${id}`)
  return plot
}

const relicById = new Map(relics.map((r) => [r.id, r]))
export function relicDef(id: string): Relic {
  const relic = relicById.get(id)
  if (!relic) throw new Error(`Relique inconnue : ${id}`)
  return relic
}

/** Terrain d'une parcelle : jeton `terrain.<slug>` quand il existe, prairie sinon. */
const TERRAIN_TOKENS = new Set(['village-square', 'meadow', 'dirt-road', 'fertile-field'])
export function plotTerrain(plotId: string): string {
  const slug = plotDef(plotId)
    .name.toLowerCase()
    .replace(/[^a-z]+/g, '-')
  return TERRAIN_TOKENS.has(slug) ? slug : 'meadow'
}

/** Couleur de sol d'une parcelle. */
export function plotColor(plotId: string): string {
  return `var(--kp-color-terrain-${plotTerrain(plotId)})`
}

/** Identité des factions (GDD §3), affichée au choix du royaume. */
export const FACTION_PITCH = {
  crown: "Économie d'Or, Moral, armée régulière.",
  dwarves: 'Rangée du bas, Pierre et Or, canons qui ignorent l’Armure.',
  elves: 'Bosquets qui grandissent, critiques, précision.',
  necropolis: 'Peste, cimetières, vol de ressources, magie.',
} as const

export const RELIC_SOURCE_LABELS = {
  shop: 'Boutique',
  elite: 'Élite',
  boss: 'Boss',
  event: 'Événement',
  finalBoss: 'Boss final',
} as const
