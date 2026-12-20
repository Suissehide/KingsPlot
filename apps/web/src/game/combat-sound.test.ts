import { simulateCombat } from '@kingsplot/engine'
import { describe, expect, it } from 'vitest'
import { buildingById } from './catalog'
import { combatCues, verdictCue } from './combat-sound'
import { Playback } from './playback'

function playback(seed: number) {
  return new Playback(
    simulateCombat({
      seed,
      defs: buildingById,
      rules: { snapshotEveryTicks: 1 },
      a: { placements: [{ uid: 'A-1', buildingId: 'B11', origin: { x: 0, y: 5 }, rotation: 0 }] },
      b: { placements: [{ uid: 'B-1', buildingId: 'B18', origin: { x: 0, y: 0 }, rotation: 0 }] },
    }),
  )
}

describe('bruitages du combat', () => {
  it('lit les événements par tranche de ticks, sans trou ni doublon', () => {
    const p = playback(11)
    const all = p.eventsBetween(-1, p.totalTicks)
    const pieces = [
      ...p.eventsBetween(-1, 40),
      ...p.eventsBetween(40, 41.5),
      ...p.eventsBetween(41.5, p.totalTicks),
    ]
    expect(pieces).toEqual(all)
    expect(all).toEqual(p.result.events)
  })

  it('fait entendre les coups du côté de la cible, un seul son par type et par côté', () => {
    const p = playback(5)
    const kingdoms = p.frame(0).kingdoms
    const cues = combatCues(p.result.events, kingdoms)
    const keys = cues.map((c) => `${c.cue}${c.pan}`)
    expect(new Set(keys).size).toBe(keys.length)
    const hit = p.result.events.find((e) => e.type === 'hit' && e.hpDamage > 0)
    if (hit && hit.type === 'hit') {
      const target = hit.side === 'A' ? 'B' : 'A'
      const cue = combatCues([hit], kingdoms)[0]
      expect(cue?.cue).toBe(hit.crit ? 'crit' : hit.magic ? 'magic' : 'hit')
      expect(Math.sign(cue?.pan ?? 0)).toBe(target === 'A' ? -1 : 1)
      expect(cue?.intensity).toBeGreaterThan(0)
      expect(cue?.intensity).toBeLessThanOrEqual(1)
    }
  })

  it('termine sur la fanfare du vainqueur vu du joueur', () => {
    expect(verdictCue('A')).toBe('victory')
    expect(verdictCue('B')).toBe('defeat')
    expect(verdictCue('draw')).toBe('draw')
  })

  it('repère les coups critiques pour le temps d’arrêt', () => {
    const p = playback(3)
    const crits = p.result.events.filter(
      (e) => e.type === 'hit' && e.crit && e.hpDamage + e.absorbed > 0,
    )
    expect(p.critTicks).toEqual([...new Set(crits.map((e) => e.tick))])
  })
})
