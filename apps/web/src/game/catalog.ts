import {
  type Building,
  buildings,
  events,
  evolutions,
  opponents,
  type Plot,
  plots,
  type Relic,
  relics,
} from '@kingsplot/data'
import { isSupported, type RunCatalog } from '@kingsplot/engine'

/** Bâtiments que le moteur sait simuler (les autres lèveraient une erreur en combat). */
export const playableBuildings: readonly Building[] = buildings.filter((b) => isSupported(b.id))

const byId = new Map<string, Building>([...buildings, ...evolutions].map((b) => [b.id, b]))

export function buildingById(id: string): Building {
  const building = byId.get(id)
  if (!building) throw new Error(`Bâtiment inconnu : ${id}`)
  return building
}

/** Factions, dans l'ordre d'affichage. */
export const FACTIONS = ['neutral', 'crown', 'dwarves', 'elves', 'necropolis'] as const

/** Couleur d'une case selon le déclencheur du bâtiment : on lit d'un coup d'œil qui attaque et qui produit. */
export const TRIGGER_COLORS = {
  active: '#a5523f',
  production: '#6f8f3f',
  passive: '#3f6f9f',
  combatStart: '#8a6aa8',
  roundEnd: '#8c7b5a',
} as const

/**
 * Contenu de la run (bâtiments, parcelles, reliques, adversaires prêts, événements) tel que le
 * moteur l'attend.
 */
export const runCatalog: RunCatalog = {
  buildings,
  evolutions,
  plots,
  relics,
  opponents,
  events,
}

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
