import { describe, expect, it } from 'vitest'
import { cellIndex, nextRotation, occupancy, place, preview, remove } from './board'
import { buildingById } from './catalog'

// B11 Barracks est un 2x1 dans le tableur
const BARRACKS = 'B11'

describe('placement sur le plateau', () => {
  it('utilise la forme du tableur', () => {
    expect(buildingById(BARRACKS).shape).toBe('2x1')
    expect(preview(BARRACKS, { x: 0, y: 0 }, 0)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ])
    expect(preview(BARRACKS, { x: 0, y: 0 }, 1)).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 1 },
    ])
  })

  it('pose, refuse un chevauchement ou un débordement, puis retire', () => {
    const first = place([], { uid: 'a', buildingId: BARRACKS, origin: { x: 0, y: 0 }, rotation: 0 })
    expect(first.ok).toBe(true)
    if (!first.ok) return

    const overlap = place(first.placements, {
      uid: 'b',
      buildingId: BARRACKS,
      origin: { x: 1, y: 0 },
      rotation: 0,
    })
    expect(overlap).toEqual({ ok: false, reason: 'overlap' })

    const outside = place(first.placements, {
      uid: 'b',
      buildingId: BARRACKS,
      origin: { x: 8, y: 0 },
      rotation: 0,
    })
    expect(outside).toEqual({ ok: false, reason: 'outOfBounds' })

    const cells = occupancy(first.placements)
    expect(cells.get(cellIndex({ x: 1, y: 0 }))).toBe('a')
    expect(remove(first.placements, 'a')).toEqual([])
  })

  it('fait tourner la rotation sur 4 pas', () => {
    expect(nextRotation(3)).toBe(0)
    expect(nextRotation(0)).toBe(1)
  })
})
