import { describe, expect, it } from 'vitest'
import { formatNumber, messagesFor } from './messages'

/** Liste les chemins des feuilles d'un catalogue de textes (chaînes et fonctions). */
function leaves(value: unknown, path = ''): string[] {
  if (typeof value === 'string' || typeof value === 'function') return [path]
  if (Array.isArray(value)) return [path]
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) =>
    leaves(v, path ? `${path}.${k}` : k),
  )
}

describe('textes de l’interface', () => {
  it('ont les mêmes clés en français et en anglais', () => {
    expect(leaves(messagesFor('en')).sort()).toEqual(leaves(messagesFor('fr')).sort())
  })

  it('accordent le pluriel', () => {
    expect(messagesFor('fr').roundResult.wins(1, 10)).toBe('1 victoire sur 10')
    expect(messagesFor('en').roundResult.lives(2, 5)).toBe('2 lives out of 5')
  })

  it('écrivent les nombres à la mode de la langue', () => {
    expect(formatNumber(0.5, 'fr')).toBe('0,5')
    expect(formatNumber(0.5, 'en')).toBe('0.5')
  })
})
