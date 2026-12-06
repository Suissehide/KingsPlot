import type { Locale } from '@kingsplot/data'
import { en } from './en'
import { fr } from './fr'

export type { Locale }

/** Textes de l'interface. Le français fait référence : l'anglais doit avoir les mêmes clés. */
export type Messages = typeof fr

export const LOCALES: readonly { value: Locale; label: string }[] = [
  { value: 'fr', label: 'Français' },
  { value: 'en', label: 'English' },
]

const catalogs: Record<Locale, Messages> = { fr, en }

export function messagesFor(locale: Locale): Messages {
  return catalogs[locale] ?? fr
}

/** Langue du navigateur si on la connaît, français sinon. */
export function detectLocale(): Locale {
  if (typeof navigator === 'undefined') return 'fr'
  const languages = navigator.languages?.length ? navigator.languages : [navigator.language]
  for (const language of languages) {
    const code = language?.slice(0, 2).toLowerCase()
    if (code === 'fr' || code === 'en') return code
  }
  return 'fr'
}

/** Nombre décimal à la mode de la langue : « 0,5 » en français, « 0.5 » en anglais. */
export function formatNumber(value: number, locale: Locale, maxDecimals = 2): string {
  return value.toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-US', {
    maximumFractionDigits: maxDecimals,
  })
}
