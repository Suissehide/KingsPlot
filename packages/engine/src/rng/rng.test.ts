import { describe, expect, it } from 'vitest'
import { Rng } from './rng.js'

describe('Rng', () => {
  it('redonne la même suite pour la même seed', () => {
    const a = new Rng(42)
    const b = new Rng(42)
    const sa = Array.from({ length: 50 }, () => a.next())
    const sb = Array.from({ length: 50 }, () => b.next())
    expect(sa).toEqual(sb)
  })

  it('donne une autre suite pour une autre seed', () => {
    expect(new Rng(1).next()).not.toEqual(new Rng(2).next())
  })

  it('tire des entiers dans [min, max], bornes comprises', () => {
    const rng = new Rng(7)
    const seen = new Set<number>()
    for (let i = 0; i < 2000; i++) {
      const n = rng.int(3, 5)
      expect(n).toBeGreaterThanOrEqual(3)
      expect(n).toBeLessThanOrEqual(5)
      seen.add(n)
    }
    expect([...seen].sort()).toEqual([3, 4, 5])
  })

  it('reste dans [0, 1) et a une moyenne proche de 0,5', () => {
    const rng = new Rng(123)
    let sum = 0
    for (let i = 0; i < 10000; i++) {
      const x = rng.next()
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
      sum += x
    }
    expect(sum / 10000).toBeCloseTo(0.5, 1)
  })

  it('chance(0) et chance(1) ne consomment pas de tirage', () => {
    const rng = new Rng(9)
    const state = rng.getState()
    expect(rng.chance(0)).toBe(false)
    expect(rng.chance(1)).toBe(true)
    expect(rng.getState()).toBe(state)
  })
})
