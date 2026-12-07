import { describe, expect, it } from 'vitest'
import { EFFECTS } from '../effects/library.js'
import { defs } from '../test-support/data.js'
import { reachMatches, reachOf } from './reach.js'

const keys = (cells: { x: number; y: number }[]) => cells.map((c) => `${c.x},${c.y}`).sort()

describe('portée', () => {
  it('Militaires dans un rayon de 1 : les quatre voisines (Recruiting Camp, B35)', () => {
    const own = [{ x: 4, y: 2 }]
    expect(keys(reachOf('B35', own, EFFECTS).cells)).toEqual(['3,2', '4,1', '4,3', '5,2'])
  })

  it('une Maison regarde ses voisines, pas sa propre case ni toute la grille', () => {
    const own = [{ x: 0, y: 0 }]
    expect(keys(reachOf('B03', own, EFFECTS).cells)).toEqual(['0,1', '1,0'])
    // Beffroi : « +1 par Chapelle de la grille » ne désigne pas d'endroit
    expect(reachOf('B34', own, EFFECTS).cells).toEqual([])
  })

  it('ne vise que les bâtiments qui remplissent le filtre', () => {
    const own = [{ x: 4, y: 2 }]
    const { selectors } = reachOf('B35', own, EFFECTS)
    expect(reachMatches(selectors, own, { x: 5, y: 2 }, defs('B11'))).toBe(true)
    expect(reachMatches(selectors, own, { x: 5, y: 2 }, defs('B01'))).toBe(false)
    expect(reachMatches(selectors, own, { x: 7, y: 2 }, defs('B11'))).toBe(false)
  })
})
