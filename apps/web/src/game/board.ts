import {
  BOARD_WIDTH,
  Board,
  type Cell,
  footprint,
  type Placement,
  type Rotation,
} from '@kingsplot/engine'
import { buildingById } from './catalog'

const shapeOf = (buildingId: string) => buildingById(buildingId).shape

export type PlaceResult =
  | { ok: true; placements: Placement[] }
  | { ok: false; reason: 'outOfBounds' | 'overlap' }

/** Pose un bâtiment s'il tient sur le plateau sans chevauchement. */
export function place(placements: readonly Placement[], placement: Placement): PlaceResult {
  const next = [...placements, placement]
  const error = Board.validate(next, shapeOf).find((e) => e.uid === placement.uid)
  if (!error) return { ok: true, placements: next }
  return { ok: false, reason: error.kind === 'outOfBounds' ? 'outOfBounds' : 'overlap' }
}

export function remove(placements: readonly Placement[], uid: string): Placement[] {
  return placements.filter((p) => p.uid !== uid)
}

/** Occupation des cases : index de case (y × largeur + x) → uid du bâtiment. */
export function occupancy(placements: readonly Placement[]): Map<number, string> {
  const cells = new Map<number, string>()
  for (const p of placements) {
    for (const cell of footprint(shapeOf(p.buildingId), p.origin, p.rotation)) {
      cells.set(cellIndex(cell), p.uid)
    }
  }
  return cells
}

/** Cases que couvrirait un bâtiment posé à `origin` (aperçu avant de poser). */
export function preview(buildingId: string, origin: Cell, rotation: Rotation): Cell[] {
  return footprint(shapeOf(buildingId), origin, rotation)
}

export function cellIndex({ x, y }: Cell): number {
  return y * BOARD_WIDTH + x
}

export function nextRotation(rotation: Rotation): Rotation {
  return ((rotation + 1) % 4) as Rotation
}
