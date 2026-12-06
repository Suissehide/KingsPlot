import { describe, expect, it } from 'vitest'
import { EFFECTS } from '../effects/library.js'
import { DEFAULT_RULES } from '../rules.js'
import { defs } from '../test-support/data.js'
import { at } from '../test-support/helpers.js'
import { computeKingdom } from './stats.js'
import { averageDps, summarizeKingdom } from './summary.js'

describe('bilan du royaume', () => {
  it('royaume vide : PV de base, régénération de base, aucun dégât', () => {
    const s = summarizeKingdom(computeKingdom([], defs, EFFECTS, DEFAULT_RULES), DEFAULT_RULES)
    expect(s.maxHp).toBe(DEFAULT_RULES.baseHp)
    expect(s.damagePerSecond).toBe(0)
    expect(s.attackers).toBe(0)
    expect(s.resources.food).toEqual({
      start: DEFAULT_RULES.startingStock.food,
      produced: DEFAULT_RULES.baseRegen.food,
      consumed: 0,
    })
  })

  it('Barracks seule : DPS moyen et consommation par seconde', () => {
    const setup = computeKingdom([at('B11', 3, 2, 0, 'bar')], defs, EFFECTS, DEFAULT_RULES)
    const s = summarizeKingdom(setup, DEFAULT_RULES)
    const def = defs('B11')
    const seconds = def.cooldown as number
    const avg = ((def.damageMin as number) + (def.damageMax as number)) / 2
    const crit = 1 + (def.critChance as number) * (DEFAULT_RULES.critMultiplier - 1)
    const expected = (avg * (def.accuracy as number) * crit) / seconds
    expect(s.attackers).toBe(1)
    expect(s.damagePerSecond).toBeCloseTo(expected, 6)
    const active = setup.actives[0]
    if (!active) throw new Error('Barracks absente')
    expect(averageDps(active, DEFAULT_RULES)).toBeCloseTo(expected, 6)
    for (const c of def.costs) {
      expect(s.resources[c.resource].consumed).toBeCloseTo(c.amount / seconds, 6)
    }
  })
})
