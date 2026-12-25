'use client'

import type { CSSProperties } from 'react'
import { useT } from '@/i18n'
import { sfx } from '@/lib/sfx'
import { useGame } from '@/state/store'
import { RoundButton } from './components'
import { cx } from './kit'
import styles from './sound-control.module.css'

/**
 * Réglage rapide du son, posé dans les menus : couper d'un clic, volume général au curseur.
 * Bouger le curseur rétablit le son. Le détail (musique, effets) reste dans les Options.
 */
export function SoundControl({ tone = 'map' }: { tone?: 'map' | 'parchment' }) {
  const volume = useGame((s) => s.options.volume)
  const muted = useGame((s) => s.options.muted)
  const setOptions = useGame((s) => s.setOptions)
  const t = useT()
  const percent = Math.round(volume.master * 100)
  const silent = muted || percent === 0

  // Un bruitage au nouveau volume, une fois celui-ci appliqué
  const sample = () => window.setTimeout(() => sfx.play('place'), 60)

  return (
    <div className={cx(styles.control, styles[tone], silent && styles.silent)}>
      <RoundButton
        icon="sound"
        size={44}
        label={muted ? t.combat.unmute : t.combat.mute}
        className={styles.button}
        onClick={() => {
          setOptions({ muted: !muted })
          if (muted) sample()
        }}
      />
      <input
        type="range"
        min={0}
        max={100}
        value={percent}
        aria-label={t.options.volume}
        aria-valuetext={t.preview.percent(percent)}
        className={styles.slider}
        style={{ '--level': `${percent}%` } as CSSProperties}
        onChange={(e) => {
          setOptions({
            volume: { ...volume, master: Number(e.target.value) / 100 },
            muted: false,
          })
          sample()
        }}
      />
      <span aria-hidden="true" className={styles.value}>
        {muted ? t.options.muted : t.preview.percent(percent)}
      </span>
    </div>
  )
}
