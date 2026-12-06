import { describe, expect, it } from 'vitest'
import { EFFECTS } from '../effects/library.js'
import type { EffectLibrary } from '../effects/types.js'
import type { Placement } from '../grid/grid.js'
import { type CombatRules, DEFAULT_RULES } from '../rules.js'
import { computeKingdom } from '../stats/stats.js'
import { defs } from '../test-support/data.js'
import { at } from '../test-support/helpers.js'
import type { CombatEvent } from './events.js'
import { simulateCombat } from './simulate.js'

/* Mécaniques ajoutées pour couvrir tout le tableur (jalon M4). */

const RICH: Partial<CombatRules> = {
  startingStock: { food: 20, gold: 20, wood: 20, stone: 20 },
}

/** Variante de la bibliothèque où un bâtiment critique à chaque frappe. */
const alwaysCrit = (id: string): EffectLibrary => ({
  ...EFFECTS,
  [id]: [...(EFFECTS[id] ?? []), { kind: 'selfMod', mod: { stat: 'critChance', value: 1 } }],
})

function fight(
  a: Placement[],
  b: Placement[],
  options: { seed?: number; rules?: Partial<CombatRules>; library?: EffectLibrary } = {},
) {
  return simulateCombat({
    seed: options.seed ?? 1,
    a: { placements: a },
    b: { placements: b },
    defs,
    ...(options.rules ? { rules: options.rules } : {}),
    ...(options.library ? { library: options.library } : {}),
  })
}

const kingdom = (placements: Placement[]) =>
  computeKingdom(placements, defs, EFFECTS, DEFAULT_RULES)
const active = (placements: Placement[], uid: string) => {
  const a = kingdom(placements).actives.find((x) => x.uid === uid)
  if (!a) throw new Error(uid)
  return a
}

type Ev<T extends CombatEvent['type']> = Extract<CombatEvent, { type: T }>
const of = <T extends CombatEvent['type']>(events: CombatEvent[], type: T, uid?: string) =>
  events.filter(
    (e): e is Ev<T> => e.type === type && (uid === undefined || ('uid' in e && e.uid === uid)),
  )

describe('stats : conditions, échos, production', () => {
  it('Gatehouse gagne 2 Armure de plus à côté d’un Rempart', () => {
    const armor = (k: ReturnType<typeof kingdom>) =>
      (k.actives.find((a) => a.uid === 'g')?.onTrigger ?? [])
        .filter((a) => a.type === 'gainArmor')
        .reduce((sum, a) => sum + (a.type === 'gainArmor' ? a.amount : 0), 0)
    const base = defs('B20').armor ?? 0
    expect(armor(kingdom([at('B20', 5, 5, 0, 'g')]))).toBe(base)
    expect(armor(kingdom([at('B20', 0, 0, 0, 'g'), at('B18', 0, 1)]))).toBe(base + 2)
  })

  it('Obelisk répète l’aura du bâtiment juste au-dessus', () => {
    const base = [at('B12', 3, 2), at('B11', 4, 2, 0, 'bar')]
    expect(active(base, 'bar').attack?.damageFlat).toBe(2)
    expect(active([...base, at('B29', 3, 3)], 'bar').attack?.damageFlat).toBe(4)
  })

  it('Windmill augmente la production des Fermes adjacentes de 50 %', () => {
    const farm = defs('B01').production[0]?.perSecond ?? 0
    const mill = defs('B02').production[0]?.perSecond ?? 0
    expect(kingdom([at('B01', 0, 0), at('B02', 2, 0)]).production.food).toBeCloseTo(
      farm * 1.5 + mill,
    )
  })

  it('Granary augmente le stock max de Nourriture', () => {
    expect(kingdom([at('B06', 0, 0)]).maxStockBonus.food).toBe(10)
  })

  it('Supply Depot : un bâtiment adjacent à deux ressources ne paie que la plus chère', () => {
    const lich = active([at('B109', 0, 0), at('B66', 2, 0, 0, 'l')], 'l')
    expect(lich.costs).toEqual([{ resource: 'gold', amount: 2 }])
  })

  it('Assassins’ Guild porte le critique des Militaires adjacents à ×2,5', () => {
    const s = active([at('B81', 0, 0), at('B11', 2, 0, 0, 'bar')], 'bar')
    expect(s.attack?.critMultiplierBonus).toBe(0.5)
  })

  it('Town Hall compte les tags différents de la grille', () => {
    // Town Hall (économie) + House (logement) + Barracks (militaire) = 3 tags
    const k = kingdom([at('B43', 0, 0), at('B03', 5, 5), at('B11', 6, 0)])
    expect(k.production.gold).toBe(0.3)
  })

  it('Gold Vein Shaft : rangée du bas obligatoire, pénalité par voisin non Nain', () => {
    const own = defs('B98').production[0]?.perSecond ?? 0
    expect(kingdom([at('B98', 0, 0)]).production.gold).toBe(0)
    expect(kingdom([at('B98', 4, 4)]).production.gold).toBe(own)
    expect(kingdom([at('B98', 4, 4), at('B03', 5, 5)]).production.gold).toBe(own - 0.1)
  })

  it('Lich Tower vole des PV à chaque frappe', () => {
    expect(active([at('B66', 0, 0, 0, 'l')], 'l').onHit).toContainEqual({
      type: 'lifesteal',
      pct: 1,
    })
  })
})

describe('combat : nouvelles actions', () => {
  it('Moat retire 1 dégât à chaque attaque ennemie et divise le Siège reçu par deux', () => {
    const r = fight(
      [at('B16', 0, 0, 0, 'bal'), at('B01', 0, 2), at('B01', 2, 2)],
      [at('B19', 8, 0)],
      { rules: RICH },
    )
    const hits = of(r.events, 'hit', 'bal')
    const def = defs('B16')
    for (const h of hits) {
      expect(h.damage).toBeGreaterThanOrEqual((def.damageMin ?? 0) - 1)
      expect(h.damage).toBeLessThanOrEqual((def.damageMax ?? 0) * 2 - 1)
    }
    const applied = of(r.events, 'status', 'bal').reduce((n, e) => n + e.delta, 0)
    expect(applied).toBe(Math.floor(hits.length / 2))
  })

  it('Blood Altar sacrifie 2 PV puis renforce la prochaine frappe d’un Militaire adjacent', () => {
    const r = fight([at('B68', 0, 0, 0, 'altar'), at('B11', 1, 0, 0, 'bar'), at('B01', 0, 1)], [], {
      rules: RICH,
    })
    const sacrifice = of(r.events, 'sacrifice', 'altar')[0]
    expect(sacrifice?.amount).toBe(2)
    const empowered = of(r.events, 'hit', 'bar').find((h) => h.tick > (sacrifice?.tick ?? 0))
    expect(empowered?.damage).toBeGreaterThanOrEqual((defs('B11').damageMin ?? 0) + 8)
  })

  it('Rune Circle déclenche immédiatement les bâtiments adjacents', () => {
    const r = fight([at('B30', 0, 0, 0, 'circle'), at('B11', 2, 0, 0, 'bar')], [], { rules: RICH })
    const circle = of(r.events, 'trigger', 'circle')[0]
    expect(circle).toBeDefined()
    const ticks = of(r.events, 'trigger', 'bar').map((e) => e.tick)
    expect(ticks.some((t) => t === circle?.tick || t === (circle?.tick ?? 0) + 1)).toBe(true)
  })

  it('Thunder Cannon étourdit l’ennemi sur critique', () => {
    const r = fight([at('B87', 0, 0, 0, 'tc')], [at('B11', 0, 0)], {
      rules: RICH,
      library: alwaysCrit('B87'),
      seed: 3,
    })
    const stun = of(r.events, 'stun', 'tc')[0]
    expect(stun).toMatchObject({ side: 'B', ms: 500 })
  })

  it('Royal Lancers : la première frappe est un critique', () => {
    const r = fight([at('B85', 0, 0, 0, 'lan')], [], { rules: RICH, seed: 9 })
    expect(of(r.events, 'hit', 'lan')[0]?.crit).toBe(true)
  })

  it('Silverleaf Archers tirent une seconde flèche sur critique', () => {
    const r = fight([at('B99', 0, 0, 0, 's')], [], {
      rules: RICH,
      library: alwaysCrit('B99'),
    })
    const triggers = of(r.events, 'trigger', 's').length
    const shots = of(r.events, 'hit', 's').length + of(r.events, 'miss', 's').length
    expect(shots).toBeGreaterThan(triggers)
  })

  it('Trebuchet Yard récupère la moitié de son cooldown quand il rate', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = fight([at('B79', 0, 0, 0, 't')], [], { rules: RICH, seed })
      const miss = of(r.events, 'miss', 't')[0]
      if (!miss) continue
      const next = of(r.events, 'trigger', 't').find((e) => e.tick > miss.tick)
      if (!next) continue
      expect(next.tick - miss.tick).toBe((defs('B79').cooldown ?? 0) * 5)
      return
    }
    throw new Error('aucun raté du Trebuchet sur 20 seeds')
  })

  it('Pikemen Square gagne 3 Armure quand l’ennemi réussit un critique', () => {
    const r = fight([at('B11', 0, 0, 0, 'bar'), at('B01', 0, 1)], [at('B111', 0, 0, 0, 'pk')], {
      rules: RICH,
      library: alwaysCrit('B11'),
    })
    const crit = of(r.events, 'hit', 'bar').find((h) => h.crit)
    expect(crit).toBeDefined()
    const armor = of(r.events, 'armor', 'pk').find((e) => e.tick === crit?.tick)
    expect(armor?.amount).toBe(3)
  })

  it('Rune Wall : l’Armure absorbe aussi les dégâts magiques', () => {
    const r = fight([at('B28', 0, 0, 0, 'w')], [at('B56', 0, 0)], { rules: RICH })
    expect(of(r.events, 'hit', 'w')[0]?.absorbed).toBeGreaterThan(0)
    const plain = fight([at('B28', 0, 0, 0, 'w')], [at('B18', 0, 0)], { rules: RICH })
    expect(of(plain.events, 'hit', 'w')[0]?.absorbed).toBe(0)
  })

  it('Siege Tower n’est arrêtée que par la moitié de l’Armure', () => {
    const r = fight([at('B110', 0, 0, 0, 'st')], [at('B18', 0, 0)], { rules: RICH, seed: 2 })
    const first = of(r.events, 'hit', 'st')[0]
    expect(first).toBeDefined()
    const armor = (defs('B18').armor ?? 0) + 4
    expect(first?.absorbed).toBe(Math.min(first?.damage ?? 0, Math.floor(armor / 2)))
  })

  it('Grand Bazaar échange la ressource la plus abondante contre la plus rare', () => {
    const r = fight([at('B113', 0, 0, 0, 'bz')], [], {
      rules: { startingStock: { food: 10, gold: 0, wood: 2, stone: 4 } },
    })
    const moves = of(r.events, 'resource', 'bz').slice(0, 2)
    expect(moves.map((m) => [m.resource, m.amount])).toEqual([
      ['food', -3],
      ['gold', 3],
    ])
  })

  it('Herbalist retire une charge de Peste', () => {
    const r = fight([at('B38', 0, 0, 0, 'h')], [at('B67', 0, 0)], { rules: RICH })
    expect(of(r.events, 'status', 'h').some((e) => e.status === 'plague' && e.delta === -1)).toBe(
      true,
    )
  })
})

describe('niveaux et effets globaux', () => {
  it('un niveau de fusion donne +50 % de stats, un niveau permanent +5 %', () => {
    const def = defs('B11')
    const lvl2 = active([{ ...at('B11', 0, 0, 0, 'bar'), level: 2 }], 'bar')
    expect(lvl2.attack?.damageMax).toBe(Math.round((def.damageMax ?? 0) * 1.5))
    const perm = active([{ ...at('B11', 0, 0, 0, 'bar'), permanentLevel: 3 }], 'bar')
    expect(perm.attack?.damageMax).toBe(Math.round((def.damageMax ?? 0) * 1.1))
  })

  it('les effets globaux (reliques) touchent tout le royaume', () => {
    const k = computeKingdom([at('B11', 0, 0, 0, 'bar')], defs, EFFECTS, DEFAULT_RULES, [
      {
        kind: 'aura',
        target: { area: 'grid', tag: 'military' },
        mod: { stat: 'damageFlat', value: 1 },
      },
      { kind: 'maxHp', value: -15 },
      { kind: 'kingdom', mod: { stat: 'startCharge', value: 0.5 } },
    ])
    expect(k.actives[0]?.attack?.damageFlat).toBe(1)
    expect(k.maxHp).toBe(DEFAULT_RULES.baseHp - 15)
    expect(k.defense.startCharge).toBe(0.5)
  })
})
