'use client'

import { useEffect } from 'react'
import { useGame } from './store'

/** Charge la sauvegarde au premier rendu ; vrai une fois la sauvegarde lue. */
export function useHydrated(): boolean {
  const hydrated = useGame((s) => s.hydrated)
  const hydrate = useGame((s) => s.hydrate)
  useEffect(() => {
    void hydrate()
  }, [hydrate])
  return hydrated
}
