'use client'

import { useRef, useState } from 'react'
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

const SHORTCUTS = [
  ['R', 'Pivoter la pièce tenue'],
  ['Échap', 'Lâcher la pièce / pause'],
  ['Espace', 'Pause du combat'],
  ['F', 'Accélérer le combat'],
  ['C', 'Combattre'],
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

  const volume = (key: keyof Options['volume']) => (v: number) =>
    setOptions({ volume: { ...options.volume, [key]: v } })

  const download = () => {
    const blob = new Blob([exportSave()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'kingsplot-sauvegarde.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  const upload = async (f: File | undefined) => {
    if (!f) return
    setImported(importSave(await f.text()))
  }

  return (
    <World scene="clearing">
      <ScreenBar back="/" title="Options" />
      <div className={common.page}>
        {!hydrated ? (
          <p className={common.loading}>Chargement…</p>
        ) : (
          <div className={styles.grid}>
            <Panel title="Son">
              <Slider label="Général" value={options.volume.master} onChange={volume('master')} />
              <Slider label="Musique" value={options.volume.music} onChange={volume('music')} />
              <Slider label="Effets" value={options.volume.effects} onChange={volume('effects')} />
              <p className={common.muted}>
                Le jeu n'a pas encore de sons : ces réglages sont gardés pour plus tard.
              </p>
            </Panel>

            <Panel title="Jeu">
              <div className={styles.line}>
                <span>Vitesse de combat</span>
                <Segmented
                  label="Vitesse de combat"
                  options={SPEEDS}
                  value={options.combatSpeed}
                  onChange={(combatSpeed) => setOptions({ combatSpeed })}
                />
              </div>
              <Toggle
                label="Chiffres de dégâts"
                checked={options.damageNumbers}
                onChange={(damageNumbers) => setOptions({ damageNumbers })}
              />
              <Toggle
                label="Aide au placement"
                hint="Surligne les destinations pendant le glisser"
                checked={options.placementHints}
                onChange={(placementHints) => setOptions({ placementHints })}
              />
              <Toggle
                label="Confirmer avant de vendre"
                checked={options.confirmSell}
                onChange={(confirmSell) => setOptions({ confirmSell })}
              />
            </Panel>

            <Panel title="Affichage">
              <Toggle
                label="Réduire les animations"
                hint="Combat sans tremblements ni chiffres qui flottent"
                checked={options.reducedMotion}
                onChange={(reducedMotion) => setOptions({ reducedMotion })}
              />
            </Panel>

            <Panel title="Raccourcis">
              <dl className={styles.shortcuts}>
                {SHORTCUTS.map(([key, action]) => (
                  <div key={key}>
                    <dt>
                      <kbd>{key}</kbd>
                    </dt>
                    <dd>{action}</dd>
                  </div>
                ))}
              </dl>
            </Panel>

            <Panel title="Sauvegarde">
              <p className={common.muted}>
                La partie est gardée dans ce navigateur. Exporte-la pour la garder ailleurs ou la
                passer sur un autre appareil.
              </p>
              <div className={common.row}>
                <PlateButton icon="arrow" onClick={download}>
                  Exporter
                </PlateButton>
                <PlateButton icon="plus" onClick={() => file.current?.click()}>
                  Importer
                </PlateButton>
                <input
                  ref={file}
                  type="file"
                  accept="application/json,.json"
                  hidden
                  onChange={(e) => void upload(e.target.files?.[0])}
                />
              </div>
              {imported && <p role="status">Sauvegarde importée.</p>}
              {notice && <p role="alert">{notice}</p>}
            </Panel>
          </div>
        )}
      </div>
    </World>
  )
}
