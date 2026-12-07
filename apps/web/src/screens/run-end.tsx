'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { buildingById } from '@/game/catalog'
import { MiniKingdom } from '@/game/mini-kingdom'
import { useContent, useT } from '@/i18n'
import { useGame } from '@/state/store'
import { useHydrated } from '@/state/use-hydrated'
import { Panel, PlateButton, RibbonButton } from '@/ui/components'
import { Icon } from '@/ui/icon'
import { RewardPlate, RibbonTitle } from '@/ui/kit'
import { useStandardRouter } from '@/ui/standard-pass'
import { World } from '@/ui/world'
import styles from './run-end.module.css'
import common from './screens.module.css'

/** Bilan de fin de run et coffre (maquette fin-de-run.html). */
export function RunEndScreen() {
  const hydrated = useHydrated()
  const router = useRouter()
  const go = useStandardRouter()
  const summary = useGame((s) => s.summary)
  const t = useT()
  const e = t.runEnd
  const content = useContent()

  useEffect(() => {
    if (hydrated && !summary) router.replace('/')
  }, [hydrated, summary, router])

  if (!hydrated || !summary) {
    return (
      <World scene="clearing">
        <p className={common.loading}>{t.common.loading}</p>
      </World>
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
    <World scene="dusk">
      <div className={common.page}>
        <header className={styles.header}>
          <div>
            <RibbonTitle tone={victory ? 'gold' : 'dark'}>
              {victory ? t.roundResult.triumph : t.roundResult.fallen}
            </RibbonTitle>
            <p className={styles.subtitle}>
              {e.subtitle(t.labels.factions[run.faction], run.round)}
            </p>
          </div>
          <RewardPlate symbol="c-renown" value={e.renown(rewards.renown)} detail={e.renownDetail} />
        </header>

        <div className={styles.columns}>
          <Panel title={e.summary}>
            <div className={styles.stats}>
              <Stat value={run.wins} label={e.wins(run.wins)} />
              <Stat value={run.losses} label={e.livesLost(run.losses)} />
              <Stat value={run.history.length} label={e.rounds} />
            </div>
            <h3 className={styles.h3}>{e.damage}</h3>
            {damage.length === 0 ? (
              <p className={common.muted}>{e.noDamage}</p>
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
                      <span className={styles.barName}>{content.name(b.id)}</span>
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
            <h3 className={styles.h3}>{e.finalKingdom}</h3>
            <div className={styles.final}>
              <MiniKingdom run={run} cell={30} label={e.yourFinalKingdom} />
            </div>
          </Panel>

          <Panel title={e.chest}>
            <div className={styles.chest}>
              <Icon name="chest" size={72} />
            </div>
            {rewards.unlocked && (
              <div className={styles.unlock}>
                <small>{e.unlocked}</small>
                <strong>{content.name(rewards.unlocked)}</strong>
              </div>
            )}
            {fragments.length === 0 ? (
              <p className={common.muted}>{e.noFragments}</p>
            ) : (
              <ul className={styles.fragments}>
                {fragments.map(([id, n]) => (
                  <li key={id}>
                    <span
                      className={styles.swatch}
                      style={{ background: `var(--kp-color-faction-${buildingById(id).faction})` }}
                    />
                    {e.fragmentsOf(content.name(id))}
                    <strong>+{n}</strong>
                  </li>
                ))}
              </ul>
            )}
            <p className={common.muted}>{e.fragmentsHint}</p>
          </Panel>
        </div>

        <footer className={styles.footer}>
          <PlateButton icon="back" onClick={() => go('/')}>
            {t.kingdom.menu}
          </PlateButton>
          <RibbonButton icon="reroll" onClick={() => go('/run/new')}>
            {e.playAgain}
          </RibbonButton>
        </footer>
      </div>
    </World>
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
