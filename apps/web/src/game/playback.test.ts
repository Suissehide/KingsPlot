import { simulateCombat } from '@kingsplot/engine'
import { describe, expect, it } from 'vitest'
import { buildingById } from './catalog'
import { Playback } from './playback'

function combat(seed: number) {
  return simulateCombat({
    seed,
    defs: buildingById,
    rules: { snapshotEveryTicks: 1 },
    a: { placements: [{ uid: 'A-1', buildingId: 'B11', origin: { x: 0, y: 5 }, rotation: 0 }] },
    b: { placements: [{ uid: 'B-1', buildingId: 'B18', origin: { x: 0, y: 0 }, rotation: 0 }] },
  })
}

describe('lecture du journal de combat', () => {
  it("donne l'état initial au tick 0 et l'état final au dernier tick", () => {
    const result = combat(42)
    const playback = new Playback(result)
    const start = playback.frame(0)
    const end = playback.frame(playback.totalTicks)

    expect(start.finished).toBe(false)
    expect(start.kingdoms.A.hp).toBe(start.kingdoms.A.maxHp)
    expect(end.finished).toBe(true)
    expect(end.kingdoms).toEqual(result.final)
  })

  it('borne le tick demandé et garde un journal court, du plus récent au plus ancien', () => {
    const playback = new Playback(combat(7))
    expect(playback.frame(-5).tick).toBe(0)
    expect(playback.frame(1e9).tick).toBe(playback.totalTicks)

    const { log } = playback.frame(playback.totalTicks)
    expect(log.length).toBeGreaterThan(0)
    expect(log.length).toBeLessThanOrEqual(8)
    for (let i = 1; i < log.length; i++) {
      expect(log[i - 1]?.tick ?? 0).toBeGreaterThanOrEqual(log[i]?.tick ?? 0)
    }
  })

  it('est déterministe : même seed, mêmes images', () => {
    const a = new Playback(combat(3)).frame(200)
    const b = new Playback(combat(3)).frame(200)
    expect(a.kingdoms).toEqual(b.kingdoms)
    expect([...a.flashes]).toEqual([...b.flashes])
  })
})
