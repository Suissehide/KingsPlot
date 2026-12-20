'use client'

import { useEffect } from 'react'
import { useGame } from '@/state/store'
import { sfx } from './sfx'

/**
 * Garde le volume des bruitages sur les options (général × effets, coupé si muet) et réveille
 * le contexte audio au premier geste du joueur, comme l'exigent les navigateurs.
 */
export function SoundSync() {
  const volume = useGame((s) => s.options.volume)
  const muted = useGame((s) => s.options.muted)
  useEffect(() => {
    sfx.setVolume(muted ? 0 : volume.master * volume.effects)
  }, [volume, muted])

  useEffect(() => {
    const unlock = () => sfx.unlock()
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])
  return null
}
