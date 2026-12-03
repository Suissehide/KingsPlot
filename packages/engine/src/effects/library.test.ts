import { describe, expect, it } from 'vitest'
import { byId } from '../test-support/data.js'
import { EFFECTS } from './library.js'
import type { Effect, Selector } from './types.js'

const buildings = byId

function selectors(e: Effect): Selector[] {
  const out: Selector[] = []
  if ('target' in e) out.push(e.target)
  if ('per' in e && e.per) out.push(e.per)
  if ('action' in e && 'target' in e.action && typeof e.action.target === 'object') {
    out.push(e.action.target)
  }
  return out
}

describe('bibliothèque d’effets', () => {
  it('ne déclare que des bâtiments du tableur', () => {
    for (const id of Object.keys(EFFECTS)) expect(buildings.has(id), id).toBe(true)
  })

  it('couvre tous les bâtiments du tableur', () => {
    const missing = [...buildings.keys()].filter((id) => !Object.hasOwn(EFFECTS, id))
    expect(missing).toEqual([])
  })

  it('ne référence que des bâtiments existants dans ses sélecteurs', () => {
    for (const effects of Object.values(EFFECTS)) {
      for (const e of effects) {
        for (const s of selectors(e))
          for (const id of [s.buildingId, ...(s.buildingIds ?? [])])
            if (id) expect(buildings.has(id), id).toBe(true)
      }
    }
  })

  it('chaque bâtiment Actif pris en charge a un cooldown dans le tableur', () => {
    for (const id of Object.keys(EFFECTS)) {
      const def = buildings.get(id)!
      if (def.trigger === 'active') expect(def.cooldown, id).toBeGreaterThan(0)
    }
  })

  it('le jeu M1 couvre attaque, production, aura, statut, soin, Armure, coût double et vol', () => {
    const ids = Object.keys(EFFECTS).map((id) => buildings.get(id)!)
    const kinds = new Set(
      Object.values(EFFECTS)
        .flat()
        .map((e) => e.kind),
    )
    expect(ids.some((d) => d.trigger === 'active' && (d.damageMax ?? 0) > 0)).toBe(true)
    expect(ids.some((d) => d.production.length > 0)).toBe(true)
    expect(ids.some((d) => d.costs.length === 2)).toBe(true)
    expect(ids.some((d) => (d.heal ?? 0) > 0)).toBe(true)
    expect(ids.some((d) => (d.armor ?? 0) > 0)).toBe(true)
    for (const k of [
      'aura',
      'selfMod',
      'onHit',
      'onTrigger',
      'combatStart',
      'damageType',
      'production',
      'maxHp',
    ]) {
      expect(kinds.has(k as Effect['kind']), k).toBe(true)
    }
  })
})
