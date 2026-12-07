import { describe, expect, it } from 'vitest'
import { parseEventEffects } from './event-effects.js'
import { events } from './index.js'

describe('codes d’effet des événements', () => {
  it('lit les effets simples et composés', () => {
    expect(parseEventEffects('seals:-3; building:rare')).toEqual({
      ok: true,
      effects: [
        { type: 'seals', amount: -3 },
        { type: 'building', rarity: 'rare' },
      ],
    })
    expect(parseEventEffects('next:drain:wood,stone')).toEqual({
      ok: true,
      effects: [
        { type: 'combat', combats: 1, effect: { kind: 'drain', resources: ['wood', 'stone'] } },
      ],
    })
    expect(parseEventEffects('combats3:status:morale:2')).toEqual({
      ok: true,
      effects: [
        { type: 'combat', combats: 3, effect: { kind: 'status', status: 'morale', amount: 2 } },
      ],
    })
  })

  it('lit les tirages et le choix sûr', () => {
    expect(parseEventEffects('chance:0.5:relic|lives:-1')).toEqual({
      ok: true,
      effects: [
        {
          type: 'chance',
          p: 0.5,
          success: [{ type: 'relic' }],
          failure: [{ type: 'lives', amount: -1 }],
        },
      ],
    })
    expect(parseEventEffects('—')).toEqual({ ok: true, effects: [] })
  })

  it('refuse un code inconnu', () => {
    expect(parseEventEffects('teleport:3').ok).toBe(false)
    expect(parseEventEffects('next:status:frenzy:2').ok).toBe(false)
  })

  it('compile les 19 événements du tableur, chacun avec un choix sûr', () => {
    expect(events).toHaveLength(19)
    for (const e of events) {
      expect(e.choices.length).toBeGreaterThanOrEqual(2)
      expect(e.minRound).toBeLessThanOrEqual(e.maxRound)
    }
  })
})
