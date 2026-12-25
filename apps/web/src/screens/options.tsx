'use client'

import { useRef, useState } from 'react'
import { LOCALES, useT } from '@/i18n'
import { sfx } from '@/lib/sfx'
import { type Options, useGame } from '@/state/store'
import { useHydrated } from '@/state/use-hydrated'
import { Panel, PlateButton, Segmented } from '@/ui/components'
import { ScreenBar, Slider, Toggle } from '@/ui/kit'
import { World } from '@/ui/world'
import styles from './options.module.css'
import common from './screens.module.css'

const SPEEDS = [
  { value: 1, label: '×1' },
  { value: 2, label: '×2' },
  { value: 4, label: '×4' },
] as const

/** Réglages (maquette options.html). Tout est gardé dans la sauvegarde locale. */
export function OptionsScreen() {
  const hydrated = useHydrated()
  const options = useGame((s) => s.options)
  const setOptions = useGame((s) => s.setOptions)
  const exportSave = useGame((s) => s.exportSave)
  const importSave = useGame((s) => s.importSave)
  const notice = useGame((s) => s.notice)
  const file = useRef<HTMLInputElement>(null)
  const [imported, setImported] = useState(false)
  const t = useT()
  const o = t.options

  const volume = (key: keyof Options['volume']) => (v: number) => {
    setOptions({ volume: { ...options.volume, [key]: v } })
    // Un bruitage au nouveau volume, une fois celui-ci appliqué
    if (key !== 'music') window.setTimeout(() => sfx.play('place'), 60)
  }

  const download = () => {
    const blob = new Blob([exportSave()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = o.saveFileName
    a.click()
    URL.revokeObjectURL(url)
  }

  const upload = async (f: File | undefined) => {
    if (!f) return
    setImported(importSave(await f.text()))
  }

  return (
    <World scene="clearing">
      <ScreenBar back="/" title={t.menu.options} />
      <div className={common.page}>
        {!hydrated ? (
          <p className={common.loading}>{t.common.loading}</p>
        ) : (
          <div className={styles.grid}>
            <Panel title={o.language}>
              <div className={styles.line}>
                <span>{o.languageLabel}</span>
                <Segmented
                  label={o.languageLabel}
                  options={LOCALES}
                  value={options.locale}
                  onChange={(locale) => setOptions({ locale })}
                />
              </div>
            </Panel>

            <Panel title={o.sound}>
              <Toggle
                label={o.mute}
                checked={options.muted}
                onChange={(muted) => setOptions({ muted })}
              />
              <Slider label={o.master} value={options.volume.master} onChange={volume('master')} />
              <Slider label={o.music} value={options.volume.music} onChange={volume('music')} />
              <Slider
                label={o.effects}
                value={options.volume.effects}
                onChange={volume('effects')}
              />
              <p className={common.muted}>{o.noSound}</p>
            </Panel>

            <Panel title={o.game}>
              <div className={styles.line}>
                <span>{o.combatSpeed}</span>
                <Segmented
                  label={o.combatSpeed}
                  options={SPEEDS}
                  value={options.combatSpeed}
                  onChange={(combatSpeed) => setOptions({ combatSpeed })}
                />
              </div>
              <Toggle
                label={o.damageNumbers}
                checked={options.damageNumbers}
                onChange={(damageNumbers) => setOptions({ damageNumbers })}
              />
              <Toggle
                label={o.placementHints}
                hint={o.placementHintsHint}
                checked={options.placementHints}
                onChange={(placementHints) => setOptions({ placementHints })}
              />
              <Toggle
                label={o.confirmSell}
                checked={options.confirmSell}
                onChange={(confirmSell) => setOptions({ confirmSell })}
              />
            </Panel>

            <Panel title={o.display}>
              <Toggle
                label={o.reducedMotion}
                hint={o.reducedMotionHint}
                checked={options.reducedMotion}
                onChange={(reducedMotion) => setOptions({ reducedMotion })}
              />
            </Panel>

            <Panel title={o.shortcuts}>
              <dl className={styles.shortcuts}>
                {o.shortcutList.map(([key, action]) => (
                  <div key={key}>
                    <dt>
                      <kbd>{key}</kbd>
                    </dt>
                    <dd>{action}</dd>
                  </div>
                ))}
              </dl>
            </Panel>

            <Panel title={o.save}>
              <p className={common.muted}>{o.saveHint}</p>
              <div className={common.row}>
                <PlateButton icon="arrow" onClick={download}>
                  {o.export}
                </PlateButton>
                <PlateButton icon="plus" onClick={() => file.current?.click()}>
                  {o.import}
                </PlateButton>
                <input
                  ref={file}
                  type="file"
                  accept="application/json,.json"
                  hidden
                  onChange={(e) => void upload(e.target.files?.[0])}
                />
              </div>
              {imported && <p role="status">{o.imported}</p>}
              {notice && <p role="alert">{notice}</p>}
            </Panel>
          </div>
        )}
      </div>
    </World>
  )
}
