'use client'

import { useEffect } from 'react'
import { useLocale } from '.'

/** Garde l'attribut `lang` de la page sur la langue choisie (lecteurs d'écran, césure). */
export function LocaleSync() {
  const locale = useLocale()
  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])
  return null
}
