import { describe, expect, it } from 'vitest'
import {
  buildings,
  decor,
  events,
  evolutions,
  GameData,
  modifiers,
  plots,
  relics,
  shapeCells,
  texts,
} from './index.js'

describe('données générées', () => {
  it('respectent les schémas zod', () => {
    expect(() =>
      GameData.parse({ buildings, decor, plots, relics, modifiers, evolutions, events, texts }),
    ).not.toThrow()
  })

  it("ont des recettes d'évolution qui pointent vers des bâtiments existants", () => {
    const ids = new Set(buildings.map((b) => b.id))
    for (const e of evolutions) for (const id of e.ingredients) expect(ids).toContain(id)
  })

  it('ont un texte dans chaque langue pour chaque contenu', () => {
    const ids = [buildings, decor, plots, relics, modifiers, evolutions, events]
      .flat()
      .map((c) => c.id)
    expect(Object.keys(texts).sort()).toEqual([...ids].sort())
    for (const b of [...buildings, ...evolutions])
      expect(texts[b.id]?.production !== undefined).toBe(b.productionText !== null)
  })

  it('ont des parcelles dont la forme correspond au nombre de cases', () => {
    for (const p of plots) expect(shapeCells[p.shape]).toHaveLength(p.cells)
  })
})
