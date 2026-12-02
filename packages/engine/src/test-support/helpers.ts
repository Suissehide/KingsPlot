import type { Placement, Rotation } from '../grid/grid.js'

let counter = 0

/** Raccourci de test : pose `buildingId` en (x, y). */
export function at(
  buildingId: string,
  x: number,
  y: number,
  rotation: Rotation = 0,
  uid?: string,
): Placement {
  counter++
  return { uid: uid ?? `${buildingId}#${counter}`, buildingId, origin: { x, y }, rotation }
}
