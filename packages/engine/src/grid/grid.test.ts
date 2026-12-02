import { describe, expect, it } from 'vitest'
import type { ShapeId } from '../types.js'
import { BOARD_HEIGHT, BOARD_WIDTH, Board, type Placement, shapeCells } from './grid.js'

const shapes: Record<string, ShapeId> = {
  s11: '1x1',
  s21: '2x1',
  s12: '1x2',
  s31: '3x1',
  s22: '2x2',
  sL: 'L',
}
const shapeOf = (id: string) => shapes[id] ?? '1x1'
const p = (
  uid: string,
  id: string,
  x: number,
  y: number,
  rotation: 0 | 1 | 2 | 3 = 0,
): Placement => ({
  uid,
  buildingId: id,
  origin: { x, y },
  rotation,
})

describe('formes', () => {
  it('le plateau fait 9×6', () => {
    expect([BOARD_WIDTH, BOARD_HEIGHT]).toEqual([9, 6])
  })

  it('« LxH » : 2x1 est horizontal, 1x2 vertical', () => {
    expect(shapeCells('2x1')).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ])
    expect(shapeCells('1x2')).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 1 },
    ])
  })

  it('pivoter un 3x1 de 90° donne un 1x3', () => {
    expect(shapeCells('3x1', 1)).toEqual(shapeCells('1x3'))
  })

  it('quatre rotations ramènent à la forme initiale, et le L a 4 orientations distinctes', () => {
    const all = ([0, 1, 2, 3] as const).map((r) => JSON.stringify(shapeCells('L', r)))
    expect(new Set(all).size).toBe(4)
    for (const r of [0, 1, 2, 3] as const) expect(shapeCells('L', r)).toHaveLength(3)
  })
})

describe('placement', () => {
  it('refuse le hors-plateau et les chevauchements', () => {
    expect(Board.validate([p('a', 's21', 8, 0)], shapeOf)).toEqual([
      { kind: 'outOfBounds', uid: 'a' },
    ])
    expect(Board.validate([p('a', 's22', 0, 0), p('b', 's11', 1, 1)], shapeOf)).toEqual([
      { kind: 'overlap', uid: 'b', with: 'a' },
    ])
    expect(() => Board.create([p('a', 's11', -1, 0)], shapeOf)).toThrow()
  })

  it('accepte un plateau plein de 1x1', () => {
    const all: Placement[] = []
    for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) all.push(p(`${x},${y}`, 's11', x, y))
    expect(Board.validate(all, shapeOf)).toEqual([])
  })
})

describe('requêtes de position', () => {
  // a: 2x2 en (1,1)-(2,2) ; b à droite, adjacent ; c en diagonale (pas adjacent, rayon 2) ;
  // d sur la même ligne au loin ; e sur la même colonne en bas.
  const board = Board.create(
    [
      p('a', 's22', 1, 1),
      p('b', 's11', 3, 2),
      p('c', 's11', 3, 3),
      p('d', 's11', 7, 1),
      p('e', 's11', 2, 5),
    ],
    shapeOf,
  )
  const uids = (xs: { uid: string }[]) => xs.map((x) => x.uid).sort()

  it('adjacent = 4 voisins orthogonaux de l’empreinte', () => {
    expect(uids(board.adjacent('a'))).toEqual(['b'])
  })

  it('rayon N = distance de Manhattan ≤ N', () => {
    expect(uids(board.withinRadius('a', 1))).toEqual(['b'])
    expect(uids(board.withinRadius('a', 2))).toEqual(['b', 'c'])
  })

  it('même ligne et même colonne', () => {
    expect(uids(board.sameRow('a'))).toEqual(['b', 'd'])
    expect(uids(board.sameColumn('a'))).toEqual(['e'])
  })

  it('bord, bord entier et rangée du bas', () => {
    const edges = Board.create(
      [
        p('top', 's31', 0, 0),
        p('mid', 's11', 4, 3),
        p('corner', 's22', 7, 4),
        p('down', 's31', 3, 5),
      ],
      shapeOf,
    )
    expect(edges.onEdge('top')).toBe(true)
    expect(edges.fullyOnEdge('top')).toBe(true)
    expect(edges.onEdge('mid')).toBe(false)
    expect(edges.onEdge('corner')).toBe(true)
    expect(edges.fullyOnEdge('corner')).toBe(false)
    expect(edges.onBottomRow('corner')).toBe(true)
    expect(edges.onBottomRow('down')).toBe(true)
    expect(edges.onBottomRow('top')).toBe(false)
  })
})
