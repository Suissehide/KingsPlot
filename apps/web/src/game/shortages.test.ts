import { describe, expect, it } from 'vitest'
import { shortages } from './shortages'

const flat = { start: 0, produced: 0, consumed: 0 }

describe('shortages', () => {
  it('annonce une ressource en déficit qui s’épuise avant la fin du combat', () => {
    const r = shortages(
      { food: flat, gold: flat, wood: { start: 3, produced: 0.3, consumed: 1.5 }, stone: flat },
      60,
    )
    expect(r).toEqual([{ resource: 'wood', seconds: 3 }])
  })

  it('ignore les bilans nuls ou positifs et les pénuries après la limite', () => {
    const r = shortages(
      {
        food: { start: 5, produced: 1, consumed: 0.5 },
        gold: { start: 0, produced: 0, consumed: 0 },
        wood: { start: 100, produced: 0, consumed: 1 },
        stone: { start: 3, produced: 1, consumed: 1 },
      },
      60,
    )
    expect(r).toEqual([])
  })

  it('garde les deux plus proches, la plus proche en premier', () => {
    const r = shortages(
      {
        food: { start: 10, produced: 0, consumed: 1 },
        gold: { start: 2, produced: 0, consumed: 1 },
        wood: { start: 6, produced: 0, consumed: 1 },
        stone: { start: 20, produced: 0, consumed: 1 },
      },
      60,
    )
    expect(r.map((s) => s.resource)).toEqual(['gold', 'wood'])
  })
})
