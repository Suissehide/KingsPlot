import { describe, expect, it } from 'vitest'
import { EFFECTS } from '../effects/library.js'
import type { Placement } from '../grid/grid.js'
import { DEFAULT_RULES } from '../rules.js'
import { defs } from '../test-support/data.js'
import { at } from '../test-support/helpers.js'
import { computeKingdom } from './stats.js'

const kingdom = (placements: Placement[]) =>
  computeKingdom(placements, defs, EFFECTS, DEFAULT_RULES)
const active = (placements: Placement[], uid: string) => {
  const a = kingdom(placements).actives.find((x) => x.uid === uid)
  if (!a) throw new Error(uid)
  return a
}

describe('stats effectives', () => {
  it('reprend les stats du tableur pour une Barracks seule', () => {
    const def = defs('B11')
    const s = active([at('B11', 3, 2, 0, 'bar')], 'bar')
    expect(s.cooldownMs).toBe(def.cooldown! * 1000)
    expect(s.costs).toEqual(def.costs)
    expect(s.attack).toMatchObject({
      damageMin: def.damageMin,
      damageMax: def.damageMax,
      damageFlat: 0,
      accuracy: def.accuracy,
      critChance: def.critChance,
      magic: false,
    })
  })

  it('Blacksmith : +2 dégâts aux Militaires adjacents seulement', () => {
    // Blacksmith en (3,2) ; Barracks (2x1) adjacente en (4,2) ; Barracks éloignée en (0,5).
    const placements = [at('B12', 3, 2), at('B11', 4, 2, 0, 'near'), at('B11', 0, 5, 0, 'far')]
    expect(active(placements, 'near').attack?.damageFlat).toBe(2)
    expect(active(placements, 'far').attack?.damageFlat).toBe(0)
  })

  it('Stable : −15 % de cooldown aux Militaires adjacents', () => {
    const placements = [at('B14', 2, 2), at('B11', 4, 2, 0, 'bar')]
    expect(active(placements, 'bar').cooldownMs).toBe(
      Math.round(defs('B11').cooldown! * 1000 * 0.85),
    )
  })

  it('Archery Tower : +1 dégât sur un bord, rien au centre', () => {
    expect(active([at('B10', 0, 3, 0, 't')], 't').attack?.damageFlat).toBe(1)
    expect(active([at('B10', 4, 3, 0, 't')], 't').attack?.damageFlat).toBe(0)
  })

  it('Sawmill : −1 Bois aux bâtiments Siège adjacents (Ballista 2 Bois → 1)', () => {
    const ballista = defs('B16')
    const placements = [at('B32', 2, 2), at('B16', 4, 2, 0, 'bal')]
    const cost = active(placements, 'bal').costs.find((c) => c.resource === 'wood')
    const base = ballista.costs.find((c) => c.resource === 'wood')!.amount
    expect(cost?.amount).toBe(base - 1)
  })

  it('Sawmill ne touche pas une tour non Siège', () => {
    const placements = [at('B32', 2, 2), at('B10', 4, 2, 0, 'arc')]
    expect(active(placements, 'arc').costs).toEqual(defs('B10').costs)
  })

  it('House : +5 PV max chacune, +3 par autre Maison adjacente', () => {
    const base = DEFAULT_RULES.baseHp
    const house = defs('B03').maxHp!
    expect(kingdom([at('B03', 0, 0)]).maxHp).toBe(base + house)
    // Trois maisons en ligne : celle du milieu a 2 voisines, les autres 1.
    const row = [at('B03', 0, 0), at('B03', 1, 0), at('B03', 2, 0)]
    expect(kingdom(row).maxHp).toBe(base + 3 * house + 3 * (1 + 2 + 1))
  })

  it('Keep : PV max du tableur et Armure à chaque déclenchement', () => {
    const keep = defs('B21')
    const k = kingdom([at('B21', 3, 2, 0, 'keep')])
    expect(k.maxHp).toBe(DEFAULT_RULES.baseHp + keep.maxHp!)
    const s = k.actives[0]!
    expect(s.attack).toBeNull()
    expect(s.onTrigger).toEqual([{ type: 'gainArmor', amount: keep.armor }])
  })

  it('Farm et Mine : production fixe, +0,2 Pierre/s pour la Mine sur un bord', () => {
    const farm = defs('B01').production
    expect(kingdom([at('B01', 3, 2)]).production.food).toBe(farm[0]!.perSecond)
    const mine = defs('B05').production
    const stone = mine.find((r) => r.resource === 'stone')!.perSecond
    expect(kingdom([at('B05', 4, 3)]).production.stone).toBe(stone)
    expect(kingdom([at('B05', 0, 3)]).production.stone).toBeCloseTo(stone + 0.2, 6)
  })

  it('Rampart : Armure du tableur, +4 seulement entièrement sur un bord', () => {
    const armor = defs('B18').armor!
    const sum = (ps: Placement[]) =>
      kingdom(ps).combatStart.reduce(
        (n, c) => n + (c.action.type === 'gainArmor' ? c.action.amount : 0),
        0,
      )
    expect(sum([at('B18', 3, 2)])).toBe(armor)
    expect(sum([at('B18', 0, 5)])).toBe(armor + 4)
    // Pivoté à la verticale contre le bord gauche.
    expect(sum([at('B18', 0, 1, 1)])).toBe(armor + 4)
  })

  it('Belfry : +2 Moral, +1 par Chapelle de la grille', () => {
    const k = kingdom([at('B34', 0, 0), at('B22', 5, 5), at('B22', 8, 0)])
    const morale = k.combatStart.reduce(
      (n, c) =>
        n + (c.action.type === 'applyStatus' && c.action.status === 'morale' ? c.action.amount : 0),
      0,
    )
    expect(morale).toBe(4)
  })

  it('Wizard Tower est magique, Rune Battery ignore l’Armure', () => {
    expect(active([at('B28', 3, 2, 0, 'w')], 'w').attack).toMatchObject({
      magic: true,
      ignoreArmor: false,
    })
    expect(active([at('B52', 3, 2, 0, 'r')], 'r').attack).toMatchObject({
      magic: false,
      ignoreArmor: true,
    })
  })

  it('refuse un bâtiment absent de la bibliothèque', () => {
    const { B113: _, ...partial } = EFFECTS
    expect(() => computeKingdom([at('B113', 0, 0)], defs, partial, DEFAULT_RULES)).toThrow(
      /non pris en charge/,
    )
  })

  it('ordonne les Actifs par position (ligne puis colonne)', () => {
    const k = kingdom([at('B10', 5, 3, 0, 'c'), at('B10', 7, 1, 0, 'b'), at('B10', 2, 1, 0, 'a')])
    expect(k.actives.map((a) => a.uid)).toEqual(['a', 'b', 'c'])
  })
})
