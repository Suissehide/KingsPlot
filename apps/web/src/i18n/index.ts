'use client'

import { contentEffect, contentName, contentProduction, type Locale } from '@kingsplot/data'
import { useMemo } from 'react'
import { useGame } from '@/state/store'
import { messagesFor } from './messages'

export { detectLocale, formatNumber, LOCALES, type Messages, messagesFor } from './messages'
export type { Locale }

/** Langue choisie dans les options. */
export function useLocale(): Locale {
  return useGame((s) => s.options.locale)
}

/** Textes de l'interface dans la langue choisie. */
export function useT() {
  return messagesFor(useLocale())
}

/** Nom, effet et production des contenus du tableur dans la langue choisie. */
export function useContent() {
  const locale = useLocale()
  return useMemo(
    () => ({
      locale,
      name: (id: string) => contentName(id, locale),
      effect: (id: string) => contentEffect(id, locale),
      production: (id: string) => contentProduction(id, locale),
    }),
    [locale],
  )
}

/** « Manche 3 », ou « Vague 3 » au bastion. */
export const roundTitle = (
  t: ReturnType<typeof useT>,
  round: number,
  mode: 'classic' | 'bastion',
) => (mode === 'bastion' ? t.bastion : t.run).round(round)
