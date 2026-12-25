import { buildings, plots as plotData, relics } from '@kingsplot/data'
import { describe, expect, it } from 'vitest'
import { EFFECTS } from '../effects/library.js'
import { footprint, type Placement, type Rotation } from '../grid/grid.js'
import { DEFAULT_RULES } from '../rules.js'
import { initialMeta } from '../run/meta.js'
import { canPlacePlot, createRun, type RunContext, sellValue } from '../run/run.js'
import type { RunCatalog } from '../run/types.js'
import { defs } from '../test-support/data.js'
import { at } from '../test-support/helpers.js'
import type { ShapeId } from '../types.js'
import { computeKingdom, type KingdomPlot } from './stats.js'

const shapeOf = (id: string) => {
  const p = plotData.find((x) => x.id === id)
  if (!p) throw new Error(id)
  return p.shape as ShapeId
}

let n = 0
const plot = (plotId: string, x: number, y: number, rotation: Rotation = 0): KingdomPlot => ({
  uid: `plot-${++n}`,
  plotId,
  cells: footprint(shapeOf(plotId), { x, y }, rotation),
})

const kingdom = (placements: Placement[], plots: KingdomPlot[] = []) =>
  computeKingdom(placements, defs, EFFECTS, DEFAULT_RULES, [], plots)
const active = (placements: Placement[], plots: KingdomPlot[], uid: string) => {
  const a = kingdom(placements, plots).actives.find((x) => x.uid === uid)
  if (!a) throw new Error(uid)
  return a
}

describe('effets des parcelles', () => {
  it('un bâtiment doit être entièrement posé sur la parcelle (Fertile Field)', () => {
    const field = plot('P03', 0, 0)
    expect(kingdom([at('B01', 0, 0)], [field]).production.food).toBeCloseTo(0.75)
    // Ferme à cheval sur le bord du champ : pas de bonus.
    expect(kingdom([at('B01', 1, 0)], [field]).production.food).toBeCloseTo(0.5)
  })

  it('Hill : +2 dégâts aux Tours seulement', () => {
    const hill = plot('P09', 0, 0)
    const flat = (id: string, plots: KingdomPlot[]) =>
      active([at(id, 0, 0, 0, 'x')], plots, 'x').attack?.damageFlat ?? 0
    expect(flat('B10', [hill]) - flat('B10', [])).toBe(2)
    expect(flat('B74', [hill]) - flat('B74', [])).toBe(0)
  })

  it('Training Field : −10 % de cooldown et +1 Nourriture par frappe aux Militaires', () => {
    const field = plot('P10', 0, 0)
    const s = active([at('B11', 0, 0, 0, 'bar')], [field], 'bar')
    expect(s.cooldownMs).toBe(Math.round((defs('B11').cooldown ?? 0) * 1000 * 0.9))
    expect(s.costs).toEqual([{ resource: 'food', amount: 3 }])
    // Une Archery Range qui payait du Bois paie en plus de la Nourriture.
    const tower = active([at('B10', 0, 0, 0, 'tower')], [field], 'tower')
    expect(tower.costs).toEqual([
      { resource: 'wood', amount: 1 },
      { resource: 'food', amount: 1 },
    ])
  })

  it('Ley Line : −20 % de cooldown aux Arcanes', () => {
    const s = active([at('B28', 0, 0, 0, 'wiz')], [plot('P11', 0, 0)], 'wiz')
    expect(s.cooldownMs).toBe(Math.round((defs('B28').cooldown ?? 0) * 1000 * 0.8))
  })

  it('Dirt Road : les bâtiments de la route comptent comme adjacents', () => {
    // Blacksmith (+2 dégâts aux Militaires adjacents) et Archery Tower aux deux bouts.
    const placements = [at('B12', 0, 0), at('B10', 2, 0, 0, 'tower')]
    const without = active(placements, [], 'tower').attack?.damageFlat ?? 0
    expect(active(placements, [plot('P02', 0, 0)], 'tower').attack?.damageFlat).toBe(without + 2)
  })

  it('Fortified Mound : +5 PV max par bâtiment posé dessus', () => {
    const placements = [at('B03', 0, 0), at('B03', 1, 1)]
    expect(kingdom(placements, [plot('P12', 0, 0)]).maxHp - kingdom(placements).maxHp).toBe(10)
  })

  it('Cursed Bog : stats +30 % et −3 PV max par bâtiment', () => {
    const bog = plot('P05', 0, 0)
    const s = active([at('B11', 0, 0, 0, 'bar')], [bog], 'bar')
    expect(s.attack?.damageMax).toBe(Math.round((defs('B11').damageMax ?? 0) * 1.3))
    const placements = [at('B11', 0, 0)]
    expect(kingdom(placements, [bog]).maxHp - kingdom(placements).maxHp).toBe(-3)
  })

  it('Riverside : stats +50 % pour l’Économie et la Nourriture', () => {
    const river = plot('P08', 0, 0)
    expect(kingdom([at('B01', 0, 0)], [river]).production.food).toBeCloseTo(0.75)
    expect(active([at('B11', 0, 0, 0, 'bar')], [river], 'bar').attack?.damageMax).toBe(
      defs('B11').damageMax,
    )
  })

  it('Holy Ground : soins des Sacrés +25 %', () => {
    const s = active([at('B22', 0, 0, 0, 'chapel')], [plot('P07', 0, 0)], 'chapel')
    expect(s.onTrigger).toContainEqual({ type: 'heal', amount: 4 })
  })

  it('Corrupted Earth : une charge de Peste en plus pour les Ténèbres', () => {
    const earth = plot('P17', 0, 0)
    const pit = active([at('B67', 0, 0, 0, 'pit')], [earth], 'pit')
    expect(pit.onTrigger).toContainEqual({
      type: 'applyStatus',
      status: 'plague',
      amount: 4,
      target: 'enemy',
    })
    // Druid Circle n'est pas Ténèbres.
    const druid = active([at('B61', 0, 0, 0, 'druid')], [earth], 'druid')
    expect(druid.onHit).toContainEqual({
      type: 'applyStatus',
      status: 'plague',
      amount: 1,
      target: 'enemy',
    })
  })

  it('Woodland : +0,1 Bois/s par case vide', () => {
    const placements = [at('B03', 0, 0)]
    const gain =
      kingdom(placements, [plot('P18', 0, 0)]).production.wood - kingdom(placements).production.wood
    expect(gain).toBeCloseTo(0.3)
  })

  it('Stone Quarry : +0,2 Pierre/s et +3 Armure par Défense au début du combat', () => {
    const k = kingdom([at('B13', 0, 0)], [plot('P04', 0, 0)])
    expect(k.production.stone).toBeCloseTo(0.2)
    expect(k.combatStart).toContainEqual({
      uid: '__kingdom__',
      action: { type: 'gainArmor', amount: 3 },
    })
  })

  it('Royal Plaza : +1 Moral par bâtiment au début du combat', () => {
    const k = kingdom([at('B03', 0, 0), at('B03', 2, 2)], [plot('P13', 0, 0)])
    expect(k.combatStart).toContainEqual({
      uid: '__kingdom__',
      action: { type: 'applyStatus', status: 'morale', amount: 2, target: 'self' },
    })
  })

  it('Market Square et Deep Vein : +0,1 Or/s par bâtiment visé', () => {
    const market = kingdom([at('B41', 0, 0)], [plot('P06', 0, 0)])
    expect(market.production.gold).toBeCloseTo(0.3)
  })
})

describe('effets de run des parcelles', () => {
  const catalog = { buildings, plots: plotData, relics } as unknown as RunCatalog
  const ctx: RunContext = { catalog, meta: initialMeta() }
  const run = createRun({ seed: 3, faction: 'crown' }, ctx)

  it('Deep Vein doit toucher la rangée du bas', () => {
    expect(canPlacePlot(run, ctx, 'P15', { x: 6, y: 0 }, 0)).toBe('plotNeedsBottomRow')
    expect(canPlacePlot(run, ctx, 'P15', { x: 6, y: 5 }, 0)).toBeNull()
  })

  it('Royal Domain : un bâtiment de la Couronne posé dessus se revend à son prix plein', () => {
    const domain = { uid: 'dom', plotId: 'P16', origin: { x: 0, y: 4 }, rotation: 0 as const }
    const crown = buildings.find((b) => b.faction === 'crown' && b.shape === '1x1')
    if (!crown) throw new Error('aucun bâtiment 1x1 de la Couronne')
    const owned = {
      uid: 'c',
      buildingId: crown.id,
      level: 1,
      origin: { x: 0, y: 4 },
      rotation: 0 as const,
    }
    expect(sellValue(ctx, owned, [domain])).toBe(crown.price)
    expect(sellValue(ctx, owned, [])).toBe(Math.floor(crown.price / 2))
  })
})
