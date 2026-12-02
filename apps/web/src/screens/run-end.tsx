'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { buildingById, FACTION_LABELS } from '@/game/catalog'
import { MiniKingdom } from '@/game/mini-kingdom'
import { useGame } from '@/state/store'
import { useHydrated } from '@/state/use-hydrated'
import { Panel, PlateButton, RibbonButton } from '@/ui/components'
import { Icon } from '@/ui/icon'
import { RewardPlate, RibbonTitle } from '@/ui/kit'
import styles from './run-end.module.css'
import common from './screens.module.css'

/** Bilan de fin de run et coffre (maquette fin-de-run.html). */
export function RunEndScreen() {
  const hydrated = useHydrated()
  const router = useRouter()
  const summary = useGame((s) => s.summary)

  useEffect(() => {
    if (hydrated && !summary) router.replace('/')
  }, [hydrated, summary, router])

  if (!hydrated || !summary) {
    return (
      <main className={common.world}>
        <p className={common.loading}>Chargement…</p>
      </main>
    )
  }

  const { run, rewards } = summary
  const victory = run.outcome === 'victory'
  const damage = Object.entries(run.damageByBuilding)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
  const top = damage[0]?.[1] ?? 1
  const fragments = Object.entries(rewards.fragments).sort((a, b) => b[1] - a[1])

  return (
    <main className={`${common.world} ${common.dark}`}>
      <div className={common.page}>
        <header className={styles.header}>
          <div>
            <RibbonTitle tone={victory ? 'gold' : 'dark'}>
              {victory ? 'Royaume triomphant' : 'Le royaume est tombé'}
            </RibbonTitle>
            <p className={styles.subtitle}>
              Fin de run · {FACTION_LABELS[run.faction]} · manche {run.round}
            </p>
          </div>
          <RewardPlate
            symbol="c-renown"
            value={`+${rewards.renown} Renommée`}
            detail="selon le nombre de victoires"
          />
        </header>

        <div className={styles.columns}>
          <Panel title="Bilan de la run">
            <div className={styles.stats}>
              <Stat value={run.wins} label={`victoire${run.wins > 1 ? 's' : ''}`} />
              <Stat
                value={run.losses}
                label={`vie${run.losses > 1 ? 's' : ''} perdue${run.losses > 1 ? 's' : ''}`}
              />
              <Stat value={run.history.length} label="manches" />
            </div>
            <h3 className={styles.h3}>Dégâts infligés</h3>
            {damage.length === 0 ? (
              <p className={common.muted}>Aucun dégât infligé.</p>
            ) : (
              <ul className={styles.bars}>
                {damage.map(([id, amount], i) => {
                  const b = buildingById(id)
                  return (
                    <li key={id}>
                      <span
                        className={styles.swatch}
                        style={{ background: `var(--kp-color-faction-${b.faction})` }}
                      />
                      <span className={styles.barName}>{b.name}</span>
                      <span className={styles.bar}>
                        <span
                          className={i === 0 ? styles.barTop : undefined}
                          style={{ width: `${(amount / top) * 100}%` }}
                        />
                      </span>
                      <span className={styles.barValue}>{Math.round(amount)}</span>
                    </li>
                  )
                })}
              </ul>
            )}
            <h3 className={styles.h3}>Royaume final</h3>
            <div className={styles.final}>
              <MiniKingdom run={run} cell={30} label="Ton royaume final" />
            </div>
          </Panel>

          <Panel title="Coffre">
            <div className={styles.chest}>
              <Icon name="chest" size={72} />
            </div>
            {rewards.unlocked && (
              <div className={styles.unlock}>
                <small>Nouveau bâtiment débloqué</small>
                <strong>{buildingById(rewards.unlocked).name}</strong>
              </div>
            )}
            {fragments.length === 0 ? (
              <p className={common.muted}>Pas de fragments : il faut au moins une victoire.</p>
            ) : (
              <ul className={styles.fragments}>
                {fragments.map(([id, n]) => (
                  <li key={id}>
                    <span
                      className={styles.swatch}
                      style={{ background: `var(--kp-color-faction-${buildingById(id).faction})` }}
                    />
                    Fragments {buildingById(id).name}
                    <strong>+{n}</strong>
                  </li>
                ))}
              </ul>
            )}
            <p className={common.muted}>
              Les fragments font monter le niveau permanent des bâtiments, dans Royaume.
            </p>
          </Panel>
        </div>

        <footer className={styles.footer}>
          <PlateButton icon="back" onClick={() => router.push('/')}>
            Menu
          </PlateButton>
          <RibbonButton icon="reroll" onClick={() => router.push('/run/new')}>
            Rejouer
          </RibbonButton>
        </footer>
      </div>
    </main>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className={styles.stat}>
      <strong>{value}</strong>
      <small>{label}</small>
    </div>
  )
}
