import { buildings, evolutions } from '@kingsplot/data'
import type { DefLookup } from '../stats/stats.js'
import type { BuildingDef } from '../types.js'

/** Bâtiments du tableur, compilés par `@kingsplot/data`. */
export const byId: ReadonlyMap<string, BuildingDef> = new Map(
  [...buildings, ...evolutions].map((b) => [b.id, b]),
)

export const defs: DefLookup = (id) => {
  const def = byId.get(id)
  if (!def) throw new Error(`Bâtiment inconnu : ${id}`)
  return def
}
