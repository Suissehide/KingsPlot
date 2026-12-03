import { type Building, buildings } from '@kingsplot/data'
import { isSupported } from '@kingsplot/engine'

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
