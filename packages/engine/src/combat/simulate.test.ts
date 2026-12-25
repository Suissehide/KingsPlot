import { describe, expect, it } from 'vitest'
import { EFFECTS } from '../effects/library.js'
import { Board, type Placement, type Rotation } from '../grid/grid.js'
import { Rng } from '../rng/rng.js'
import { type CombatRules, DEFAULT_RULES } from '../rules.js'
import { defs } from '../test-support/data.js'
import { at } from '../test-support/helpers.js'
import { RESOURCES } from '../types.js'
import type { CombatEvent } from './events.js'
import { type CombatOrder, simulateCombat } from './simulate.js'

function fight(a: Placement[], b: Placement[], seed = 1, rules?: Partial<CombatRules>) {
  return simulateCombat({
    seed,
    a: { placements: a },
    b: { placements: b },
    defs,
    ...(rules ? { rules } : {}),
  })
}

type Ev<T extends CombatEvent['type']> = Extract<CombatEvent, { type: T }>
const of = <T extends CombatEvent['type']>(events: CombatEvent[], type: T, uid?: string) =>
  events.filter(
    (e): e is Ev<T> => e.type === type && (uid === undefined || ('uid' in e && e.uid === uid)),
  )

const maxTicks = (DEFAULT_RULES.maxDurationSeconds * 1000) / DEFAULT_RULES.tickMs

describe('déterminisme', () => {
  const a = [at('B11', 0, 0), at('B12', 2, 0), at('B10', 0, 1), at('B01', 3, 3)]
  const b = [at('B16', 4, 4), at('B32', 5, 4), at('B18', 0, 5), at('B22', 8, 0)]

  it('même seed, mêmes entrées : même journal', () => {
    expect(fight(a, b, 42)).toEqual(fight(a, b, 42))
  })

  it('une autre seed donne un autre journal', () => {
    expect(fight(a, b, 1).events).not.toEqual(fight(a, b, 2).events)
  })
})

describe('déroulé du combat', () => {
  it('commence par combatStart, finit par combatEnd, et respecte la limite de temps', () => {
    const r = fight([at('B04', 0, 0)], [at('B04', 0, 0)], 1, { blazePerSecond: 0 })
    expect(r.events[0]?.type).toBe('combatStart')
    expect(r.events.at(-1)?.type).toBe('combatEnd')
    expect(r.reason).toBe('timeout')
    expect(r.winner).toBe('draw')
    expect(r.ticks).toBe(maxTicks)
  })

  it("l'embrasement (30 s) termine un combat sans attaquant avant la limite de temps", () => {
    const r = fight([at('B21', 0, 0)], [at('B04', 0, 0)])
    const burns = of(r.events, 'burn')
    expect(burns[0]?.tick).toBe(300)
    expect(r.reason).toBe('ko')
    expect(r.winner).toBe('A')
    expect(r.ticks).toBeLessThan(maxTicks)
  })

  it('un ordre ne change rien avant son tick, puis agit ; un royaume blessé commence blessé', () => {
    const input = {
      seed: 3,
      defs,
      a: { placements: [at('B11', 0, 0)] },
      b: { placements: [at('B11', 0, 0)], hpRatio: 0.5 },
    }
    const plain = simulateCombat(input)
    const order = { tick: 100, side: 'A', id: 'wall', actions: [{ type: 'gainArmor', amount: 9 }] }
    const helped = simulateCombat({ ...input, orders: [order as CombatOrder] })
    const early = (e: CombatEvent[]) => e.filter((x) => x.tick < 100)
    expect(early(helped.events)).toEqual(early(plain.events))
    expect(helped.events).toContainEqual({
      type: 'armor',
      tick: 100,
      side: 'A',
      uid: 'wall',
      amount: 9,
    })
    const start = plain.events.find((e) => e.type === 'combatStart')
    expect(start?.type === 'combatStart' && start.kingdoms.B.hp).toBe(DEFAULT_RULES.baseHp / 2)
  })

  it('un bâtiment Actif se déclenche au bout de son cooldown (tick de 100 ms)', () => {
    const r = fight([at('B11', 0, 0, 0, 'bar')], [])
    const first = of(r.events, 'trigger', 'bar')[0]!
    expect(first.tick * DEFAULT_RULES.tickMs).toBe(defs('B11').cooldown! * 1000)
  })

  it('le royaume qui tombe à 0 PV perd', () => {
    const r = fight([at('B11', 0, 0), at('B01', 0, 1), at('B01', 2, 1)], [], 3)
    expect(r.reason).toBe('ko')
    expect(r.winner).toBe('A')
    expect(r.final.B.hp).toBe(0)
  })

  it('résout A puis B dans un même tick', () => {
    const r = fight([at('B11', 0, 0, 0, 'a')], [at('B11', 0, 0, 0, 'b')])
    const t = of(r.events, 'trigger')
    expect(t[0]?.tick).toBe(t[1]?.tick)
    expect([t[0]?.side, t[1]?.side]).toEqual(['A', 'B'])
  })
})

describe('ressources de combat', () => {
  it('saute son tour sans Or : Mercenary Camp ne frappe jamais sans production d’Or', () => {
    const r = fight([at('B15', 0, 0, 0, 'merc')], [])
    expect(of(r.events, 'trigger', 'merc')).toHaveLength(0)
    const skipped = of(r.events, 'skipped', 'merc')
    expect(skipped.length).toBeGreaterThan(0)
    for (const s of skipped) expect(s.missing).toEqual(['gold'])
  })

  it('Mercenary Camp se paie en Or quand une Mine en produit', () => {
    const r = fight([at('B15', 0, 0, 0, 'merc'), at('B05', 0, 1), at('B05', 1, 1)], [], 5)
    expect(of(r.events, 'trigger', 'merc').length).toBeGreaterThan(0)
  })

  it('deux ressources : sans Or, le Bastion ne paie rien, pas même son Bois', () => {
    const r = fight([at('B17', 3, 2, 0, 'bas')], [])
    expect(of(r.events, 'trigger', 'bas')).toHaveLength(0)
    for (const s of of(r.events, 'skipped', 'bas')) expect(s.missing).toEqual(['gold'])
    expect(r.final.A.resources.wood).toBe(DEFAULT_RULES.startingStock.wood)
  })

  it('la Nourriture régénère de base et la Ferme évite les tours sautés', () => {
    const hungry = fight([at('B11', 0, 0, 0, 'bar')], [at('B21', 0, 0)])
    expect(of(hungry.events, 'skipped', 'bar').some((s) => s.missing.includes('food'))).toBe(true)
    const fed = fight([at('B11', 0, 0, 0, 'bar'), at('B01', 0, 1)], [at('B21', 0, 0)])
    expect(of(fed.events, 'skipped', 'bar')).toHaveLength(0)
  })

  it('Raiders’ Camp vole de l’Or à l’ennemi à chaque frappe', () => {
    const r = fight(
      [at('B108', 0, 0, 0, 'raid'), at('B01', 0, 1)],
      [at('B05', 0, 0), at('B05', 1, 0), at('B21', 4, 4)],
      8,
    )
    const steals = of(r.events, 'steal', 'raid')
    const hits = of(r.events, 'hit', 'raid')
    expect(steals).toHaveLength(hits.length)
    expect(steals.some((s) => s.amount > 0)).toBe(true)
    for (const s of steals) expect(s.amount).toBeLessThanOrEqual(2)
  })
})

describe('attaque', () => {
  it('dégâts dans [min, max] + bonus plats, ×2 sur critique', () => {
    const def = defs('B10')
    for (let seed = 1; seed <= 20; seed++) {
      // Archery Tower sur un bord (+1) et adjacente à un Blacksmith (+2).
      const r = fight(
        [at('B10', 0, 0, 0, 't'), at('B12', 1, 0), at('B01', 0, 1)],
        [at('B21', 4, 2)],
        seed,
      )
      for (const h of of(r.events, 'hit', 't')) {
        const lo = def.damageMin! + 3
        const hi = def.damageMax! + 3
        const k = h.crit ? DEFAULT_RULES.critMultiplier : 1
        expect(h.damage).toBeGreaterThanOrEqual(lo * k)
        expect(h.damage).toBeLessThanOrEqual(hi * k)
        expect(h.absorbed + h.hpDamage).toBeLessThanOrEqual(h.damage)
      }
    }
  })

  it('la précision suit le tableur, et la Fumée ennemie la fait baisser', () => {
    const rate = (enemy: Placement[]) => {
      let hits = 0
      let total = 0
      for (let seed = 1; seed <= 60; seed++) {
        const r = fight([at('B10', 4, 2, 0, 't'), at('B32', 0, 0), at('B32', 0, 1)], enemy, seed)
        hits += of(r.events, 'hit', 't').length
        total += of(r.events, 'hit', 't').length + of(r.events, 'miss', 't').length
      }
      return hits / total
    }
    const clean = rate([at('B21', 0, 0)])
    const smoked = rate([at('B21', 0, 0), at('B78', 5, 5), at('B78', 7, 5)])
    expect(clean).toBeCloseTo(defs('B10').accuracy!, 1)
    expect(smoked).toBeLessThan(clean - 0.1)
  })

  it('l’Armure absorbe les dégâts physiques avant les PV', () => {
    const r = fight([at('B11', 0, 0, 0, 'bar'), at('B01', 0, 1)], [at('B18', 0, 0)], 4)
    const first = of(r.events, 'hit', 'bar')[0]!
    expect(first.absorbed).toBe(Math.min(first.damage, defs('B18').armor! + 4))
    expect(first.hpDamage).toBe(first.damage - first.absorbed)
  })

  it('Rune Battery ignore l’Armure', () => {
    const r = fight(
      [at('B52', 3, 2, 0, 'rb'), at('B05', 0, 0), at('B05', 1, 0)],
      [at('B18', 0, 0)],
      4,
    )
    const hits = of(r.events, 'hit', 'rb')
    expect(hits.length).toBeGreaterThan(0)
    for (const h of hits) expect(h.absorbed).toBe(0)
  })

  it('Wizard Tower : dégâts magiques, ne rate jamais, ignore l’Armure, ne critique pas', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const r = fight(
        [at('B28', 3, 2, 0, 'wiz'), at('B05', 0, 0), at('B05', 1, 0), at('B05', 2, 0)],
        [at('B18', 0, 0), at('B78', 5, 5), at('B78', 7, 5)],
        seed,
      )
      expect(of(r.events, 'miss', 'wiz')).toHaveLength(0)
      for (const h of of(r.events, 'hit', 'wiz')) {
        expect(h).toMatchObject({ magic: true, crit: false, absorbed: 0 })
      }
    }
  })
})

describe('statuts', () => {
  it('Ballista Tower : 1 Siège par frappe, plafonné à 10, qui ralentit l’ennemi', () => {
    const ballista = [at('B16', 4, 2), at('B32', 5, 2), at('B32', 5, 3), at('B01', 0, 0)]
    const enemy = [at('B11', 0, 0, 0, 'bar'), at('B01', 0, 1), at('B01', 2, 1), at('B21', 6, 4)]
    const slowed = fight(ballista, enemy, 6)
    const sieges = of(slowed.events, 'status').filter((e) => e.status === 'siege' && e.side === 'B')
    expect(sieges.length).toBeGreaterThan(0)
    for (const s of sieges) expect(s.total).toBeLessThanOrEqual(DEFAULT_RULES.siegeMaxStacks)
    const base = fight([at('B01', 0, 0)], enemy, 6)
    const count = (r: typeof base) =>
      of(r.events, 'trigger', 'bar').length + of(r.events, 'skipped', 'bar').length
    expect(count(slowed)).toBeLessThan(count(base))
  })

  it('Bastion : 2 Brûlure par frappe, 1 dégât/s par charge, −1 charge toutes les 2 s', () => {
    const r = fight(
      [at('B17', 3, 2, 0, 'bas'), at('B05', 0, 0), at('B05', 1, 0), at('B01', 0, 4)],
      [at('B21', 0, 0)],
      2,
    )
    const hits = of(r.events, 'hit', 'bas')
    expect(hits.length).toBeGreaterThan(0)
    const applied = of(r.events, 'status', 'bas').filter((e) => e.status === 'burn')
    expect(applied).toHaveLength(hits.length)
    for (const a of applied) expect(a.delta).toBe(2)
    const burns = of(r.events, 'burn').filter((e) => e.side === 'B')
    expect(burns.length).toBeGreaterThan(0)
    for (const b of burns) expect(b.tick % 10).toBe(0)
    const decays = of(r.events, 'status').filter((e) => e.status === 'burn' && e.delta === -1)
    for (const d of decays) expect(d.tick % 20).toBe(0)
  })

  it('Peste : −10 % de soins reçus par charge', () => {
    const r = fight(
      [at('B22', 0, 0, 0, 'ch'), at('B21', 4, 4)],
      [at('B67', 0, 0), at('B11', 3, 3), at('B01', 3, 4)],
      9,
    )
    const heals = of(r.events, 'heal', 'ch')
    expect(heals.length).toBeGreaterThan(0)
    const plagued = of(r.events, 'status').filter((e) => e.status === 'plague' && e.side === 'A')
    expect(plagued.length).toBeGreaterThan(0)
    const heal = defs('B22').heal!
    let plague = 0
    let reduced = 0
    for (const e of r.events) {
      if (e.type === 'status' && e.side === 'A' && e.status === 'plague') plague = e.total
      if (e.type === 'heal' && e.uid === 'ch') {
        const cap = Math.round(heal * Math.max(0, 1 - DEFAULT_RULES.plagueHealing * plague))
        expect(e.amount).toBeLessThanOrEqual(cap)
        if (plague > 0 && e.amount > 0) reduced++
      }
    }
    expect(reduced).toBeGreaterThan(0)
  })

  it('le soin ne dépasse pas les PV max', () => {
    const r = fight([at('B04', 0, 0, 0, 'well')], [], 1, { blazePerSecond: 0 })
    for (const h of of(r.events, 'heal', 'well')) expect(h.amount).toBe(0)
  })

  it('Belfry et Lookout Post : Moral et Vigilance au début du combat', () => {
    const r = fight([at('B34', 0, 0), at('B22', 2, 0), at('B77', 4, 0)], [])
    const start = r.events.find((e) => e.type === 'combatStart')
    expect(start?.type === 'combatStart' && start.kingdoms.A.statuses).toMatchObject({
      morale: 3,
      vigilance: 3,
    })
  })

  it('le Moral perd 1 charge toutes les 3 s', () => {
    const r = fight([at('B34', 0, 0)], [])
    const decays = of(r.events, 'status').filter((e) => e.status === 'morale' && e.delta === -1)
    expect(decays.map((d) => d.tick)).toEqual([30, 60])
  })
})

describe('propriétés (royaumes aléatoires)', () => {
  const ids = Object.keys(EFFECTS)

  function randomKingdom(rng: Rng, prefix: string): Placement[] {
    const out: Placement[] = []
    for (let tries = 0; tries < 40 && out.length < 10; tries++) {
      const id = ids[rng.int(0, ids.length - 1)]!
      const p: Placement = {
        uid: `${prefix}${tries}`,
        buildingId: id,
        origin: { x: rng.int(0, 8), y: rng.int(0, 5) },
        rotation: rng.int(0, 3) as Rotation,
      }
      if (Board.validate([...out, p], (b) => defs(b).shape).length === 0) out.push(p)
    }
    return out
  }

  it('aucune ressource négative ou au-dessus du stock max, PV dans [0, max], rejouable', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rng = new Rng(seed * 7919)
      const a = randomKingdom(rng, 'a')
      const b = randomKingdom(rng, 'b')
      const r = fight(a, b, seed)
      for (const e of r.events) {
        if (e.type !== 'snapshot' && e.type !== 'combatStart' && e.type !== 'combatEnd') continue
        for (const side of ['A', 'B'] as const) {
          const k = e.kingdoms[side]
          const bonus = r.setup[side].maxStockBonus
          expect(k.hp).toBeGreaterThanOrEqual(0)
          expect(k.hp).toBeLessThanOrEqual(k.maxHp)
          expect(k.armor).toBeGreaterThanOrEqual(0)
          for (const res of RESOURCES) {
            expect(k.resources[res]).toBeGreaterThanOrEqual(0)
            expect(k.resources[res]).toBeLessThanOrEqual(DEFAULT_RULES.maxStock + bonus[res])
          }
          for (const v of Object.values(k.statuses)) expect(v).toBeGreaterThanOrEqual(0)
          expect(k.statuses.siege).toBeLessThanOrEqual(DEFAULT_RULES.siegeMaxStacks)
        }
      }
      expect(r.ticks).toBeLessThanOrEqual(maxTicks)
      expect(fight(a, b, seed).events).toEqual(r.events)
    }
  })
})
