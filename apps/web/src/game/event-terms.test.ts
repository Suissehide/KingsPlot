import { contentName } from '@kingsplot/data'
import { createRun, initialMeta, type RunContext } from '@kingsplot/engine'
import { describe, expect, it } from 'vitest'
import { messagesFor } from '../i18n/messages'
import { runCatalog } from './catalog'
import { choiceTerms } from './event-terms'

const ctx: RunContext = { catalog: runCatalog, meta: initialMeta() }
const run = createRun({ seed: 42, faction: 'crown' }, ctx)
const env = (locale: 'fr' | 'en' = 'fr') => ({
  run,
  ctx,
  t: messagesFor(locale),
  name: (id: string) => contentName(id, locale),
})

const choice = (eventId: string, index: number) => {
  const event = runCatalog.events?.find((e) => e.id === eventId)
  const c = event?.choices[index]
  if (!c) throw new Error(`${eventId}/${index} absent`)
  return c
}

describe('termes des propositions d’événement', () => {
  it('range coût et gain, et retire le coût du libellé', () => {
    const terms = choiceTerms(choice('V01', 0), env())
    expect(terms.label).toBe('Acheter une babiole')
    expect(terms.sections.map((s) => s.tone)).toEqual(['cost', 'gain'])
    expect(terms.sections[0]?.lines[0]?.text).toBe('3 Sceaux')
    expect(terms.sections[1]?.lines[0]?.text).toBe('Un bâtiment rare au hasard')
    expect(terms.sections[1]?.lines[0]?.detail).toBe('Placé dans ta réserve')
  })

  it('dit que le cadeau va dans la caravane quand la réserve est pleine', () => {
    const full = { ...run, reserveSlots: run.reserve.length }
    const terms = choiceTerms(choice('V01', 0), { ...env(), run: full })
    expect(terms.sections[1]?.lines[0]?.detail).toMatch(/caravane/)
  })

  it('laisse un choix sans effet vide', () => {
    const terms = choiceTerms(choice('V01', 2), env())
    expect(terms.sections).toEqual([])
    expect(terms.gamble).toBeNull()
  })

  it('montre les deux issues d’un tirage avec leur signe', () => {
    const terms = choiceTerms(choice('V10', 0), env())
    expect(terms.label).toBe('Miser 3 Sceaux')
    expect(terms.gamble?.label).toBe('Une chance sur deux')
    expect(terms.gamble?.success[0]?.text).toBe('+4 Sceaux')
    expect(terms.gamble?.failure[0]?.text).toBe('−3 Sceaux')
  })

  it('classe les statuts et donne la durée', () => {
    const plague = choiceTerms(choice('V06', 1), env())
    expect(plague.sections[0]?.tone).toBe('cost')
    expect(plague.sections[0]?.lines[0]).toMatchObject({
      text: 'Peste 4 sur ton royaume',
      when: 'Au prochain combat',
    })
    const morale = choiceTerms(choice('V15', 0), env())
    expect(morale.sections[0]?.tone).toBe('gain')
    expect(morale.sections[0]?.lines[0]?.when).toBe('Pendant les 3 prochains combats')
  })

  it('met l’élite dans les risques', () => {
    const terms = choiceTerms(choice('V03', 2), env())
    expect(terms.sections[0]?.tone).toBe('risk')
  })

  it('a des textes en anglais', () => {
    const terms = choiceTerms(choice('V02', 1), env('en'))
    expect(terms.sections[0]?.lines[0]?.text).toBe('+5 Food when the fight starts')
    expect(terms.sections[0]?.lines[0]?.when).toBe('For the next 3 fights')
  })
})
