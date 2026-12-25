'use client'

import { useEffect } from 'react'
import { useGame } from '@/state/store'
import { sfx } from './sfx'

/**
 * Garde le volume des bruitages sur les options (général × effets, coupé si muet) et réveille
 * le contexte audio au premier geste du joueur, comme l'exigent les navigateurs. Donne aussi leur
 * petit bruit à tous les boutons.
 */
export function SoundSync() {
  const volume = useGame((s) => s.options.volume)
  const muted = useGame((s) => s.options.muted)
  useEffect(() => {
    sfx.setVolume(muted ? 0 : volume.master * volume.effects)
  }, [volume, muted])

  useEffect(() => {
    const unlock = () => sfx.unlock()
    const press = (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target : null
      // Les pièces du domaine et de la caravane (`data-target`) ont leurs propres bruitages
      const control = target?.closest(
        'button, [role="tab"], input[type="checkbox"], input[type="radio"]',
      )
      if (control && !control.hasAttribute('data-target')) sfx.tap()
    }
    window.addEventListener('click', press)
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('click', press)
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])
  return null
}
