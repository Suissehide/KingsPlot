import { buildings, contentEffect } from '@kingsplot/data'
import { describe, expect, it } from 'vitest'
import { effectLines } from './effect-lines'

const byId = (id: string) => {
  const b = buildings.find((x) => x.id === id)
  if (!b) throw new Error(id)
  return b
}
const lines = (id: string, locale: 'fr' | 'en' = 'fr') =>
  effectLines(contentEffect(id, locale), byId(id), locale)

describe('effectLines', () => {
  it('retire du Beffroi les PV max déjà en tuile et le moment déjà en en-tête', () => {
    const { effects, bonuses } = lines('B34')
    expect(effects).toEqual([{ text: '+3 Moral global' }])
    expect(bonuses).toEqual([{ text: '+1 Moral global par Chapelle de la grille', area: 'grid' }])
    expect(lines('B34', 'en').effects).toEqual([{ text: '+3 global Morale' }])
  })

  it("garde l'unité d'un bonus qui suivait une stat retirée", () => {
    expect(lines('B54').bonuses).toEqual([
      { text: '+2 Armure par bâtiment posé sur la rangée du bas', area: 'bottomRow' },
    ])
  })

  it("garde le moment d'une ligne qui n'est pas le déclenchement du bâtiment", () => {
    expect(lines('B08').bonuses).toEqual([
      {
        text: '+2 Moral aux Militaires dans un rayon de 2',
        when: 'Début de combat',
        area: 'radius',
      },
    ])
  })

  it('ne lit pas « Siège » comme une condition ni « arrow » comme une ligne', () => {
    expect(lines('B39').bonuses).toEqual([])
    expect(lines('B99', 'en').bonuses).toEqual([])
  })

  it('vide la fiche quand tout est déjà en tuiles ou en production', () => {
    for (const id of ['B01', 'B04', 'B21']) {
      expect(lines(id)).toEqual({ effects: [], bonuses: [] })
    }
  })

  it('range autant de lignes en français et en anglais pour chaque bâtiment', () => {
    for (const b of buildings) {
      const [fr, en] = (['fr', 'en'] as const).map((l) => effectLines(contentEffect(b.id, l), b, l))
      expect([b.id, en?.effects.length, en?.bonuses.length]).toEqual([
        b.id,
        fr?.effects.length,
        fr?.bonuses.length,
      ])
    }
  })
})
