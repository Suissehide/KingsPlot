'use client'

import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  footprint,
  META_RULES,
  modeOf,
  runGoal,
} from '@kingsplot/engine'
import { useRouter } from 'next/navigation'
import { type CSSProperties, useEffect } from 'react'
import { BuildingModel } from '@/game/building-model'
import { buildingById } from '@/game/catalog'
import { MiniKingdom } from '@/game/mini-kingdom'
import { roundTitle, useContent, useT } from '@/i18n'
import { sfx } from '@/lib/sfx'
import { ctxOf, type RunSummary, useGame } from '@/state/store'
import { useHydrated } from '@/state/use-hydrated'
import { HudCounter, PlateButton, RibbonButton } from '@/ui/components'
import { SpriteSymbol } from '@/ui/icon'
import { cx, RibbonTitle } from '@/ui/kit'
import { useStandardRouter } from '@/ui/standard-pass'
import { World, WorldBackdrop } from '@/ui/world'
import styles from './run-end.module.css'
import common from './screens.module.css'

/**
 * Fin de run, posée sur la carte comme la construction et le combat : HUD en haut, le domaine
 * final au centre (en ruines et fumant après une défaite), le butin à gauche, le bilan à
 * droite, les actions en bas.
 */
export function RunEndScreen() {
  const hydrated = useHydrated()
  const router = useRouter()
  const go = useStandardRouter()
  const summary = useGame((s) => s.summary)
  const meta = useGame((s) => s.meta)
  const t = useT()
  const e = t.runEnd
  const content = useContent()

  useEffect(() => {
    if (hydrated && !summary) router.replace('/')
  }, [hydrated, summary, router])

  const unlocked = Boolean(summary?.rewards.unlocked)
  useEffect(() => {
    if (unlocked) sfx.play('unlock')
  }, [unlocked])

  if (!hydrated || !summary) {
    return (
      <World scene="clearing">
        <p className={common.loading}>{t.common.loading}</p>
      </World>
    )
  }

  const { run, rewards } = summary
  const victory = run.outcome === 'victory'
  const maxLives = run.lives + run.losses
  const damage = Object.entries(run.damageByBuilding)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
  const top = damage[0]?.[1] ?? 1
  const fragments = Object.entries(rewards.fragments).sort((a, b) => b[1] - a[1])

  return (
    <div className={cx(styles.screen, victory ? styles.victory : styles.defeat)}>
      <div className={styles.ground} aria-hidden="true">
        <WorldBackdrop scene="ruins" />
      </div>
      <div className={styles.veil} aria-hidden="true" />

      <header className={styles.hud}>
        <span className={styles.round}>{roundTitle(t, run.round, modeOf(run))}</span>
        <span
          className={styles.hearts}
          role="img"
          aria-label={t.roundResult.lives(run.lives, maxLives)}
        >
          {Array.from({ length: maxLives }, (_, i) => (
            <SpriteSymbol
              // biome-ignore lint/suspicious/noArrayIndexKey: cœurs fixes
              key={i}
              id={i < run.lives ? 'c-heart' : 'c-heart-empty'}
              width={24}
            />
          ))}
        </span>
        <HudCounter
          symbol="c-trophy"
          value={`${run.wins}/${runGoal(ctxOf(meta), modeOf(run))}`}
          label={t.shop.wins}
        />
        <span
          className={styles.faction}
          style={{ background: `var(--kp-color-faction-${run.faction})` }}
        >
          <SpriteSymbol id={`banner-${run.faction}`} width={18} />
          {t.labels.factions[run.faction]}
        </span>
        <span className={styles.renown}>
          <SpriteSymbol id="c-renown" width={44} />
          <span className={styles.renownText}>
            <span className={styles.renownValue}>{e.renown(rewards.renown)}</span>
            <span className={styles.renownDetail}>{e.renownDetail}</span>
          </span>
        </span>
      </header>

      <div className={styles.middle}>
        <aside className={styles.spoils} aria-label={e.chest}>
          <Chest />
          <h2 className={styles.tab}>{e.chest}</h2>
          {rewards.unlocked && <Unlocked id={rewards.unlocked} label={e.unlocked} />}
          {fragments.length === 0 ? (
            <p className={styles.note}>{e.noFragments}</p>
          ) : (
            <ul className={styles.tokens}>
              {fragments.map(([id, n]) => {
                const level = meta.levels[id] ?? 1
                const have = meta.fragments[id] ?? n
                const need = META_RULES.levelFragments(level)
                return <Spoil key={id} id={id} gained={n} have={have} need={need} />
              })}
            </ul>
          )}
          {fragments.length > 0 && <p className={styles.note}>{e.fragmentsHint}</p>}
        </aside>

        <section className={styles.center} aria-label={e.yourFinalKingdom}>
          <div className={styles.title}>
            <RibbonTitle tone={victory ? 'gold' : 'dark'}>
              {victory ? t.roundResult.triumph : t.roundResult.fallen}
            </RibbonTitle>
            <p className={styles.line}>
              {victory
                ? (run.bastion ? t.bastion : e).triumphLine(run.wins)
                : (run.bastion ? t.bastion : e).fallenLine(run.round)}
            </p>
          </div>
          <div className={styles.domain}>
            <MiniKingdom
              run={run}
              cell={48}
              cellSize="var(--end-cell)"
              label={e.yourFinalKingdom}
            />
            {!victory && <Smoke run={run} />}
          </div>
        </section>

        <aside className={styles.ledger}>
          <h2 className={styles.tab}>{e.summary}</h2>
          <dl className={styles.stats}>
            <div>
              <dt>{e.wins(run.wins)}</dt>
              <dd>{run.wins}</dd>
            </div>
            <div>
              <dt>{e.livesLost(run.losses)}</dt>
              <dd>{run.losses}</dd>
            </div>
            <div>
              <dt>{e.rounds}</dt>
              <dd>{run.history.length}</dd>
            </div>
          </dl>
          <h3 className={styles.h3}>{e.damage}</h3>
          {damage.length === 0 ? (
            <p className={styles.muted}>{e.noDamage}</p>
          ) : (
            <ol className={styles.bars}>
              {damage.map(([id, amount], i) => {
                const b = buildingById(id)
                return (
                  <li key={id}>
                    <span className={styles.barName}>
                      <span
                        className={styles.swatch}
                        style={{ background: `var(--kp-color-faction-${b.faction})` }}
                      />
                      {content.name(b.id)}
                    </span>
                    <span className={styles.barValue}>{Math.round(amount)}</span>
                    <span className={styles.bar}>
                      <span
                        className={i === 0 ? styles.barTop : undefined}
                        style={{ width: `${(amount / top) * 100}%` }}
                      />
                    </span>
                  </li>
                )
              })}
            </ol>
          )}
        </aside>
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
  )
}

/** Coffre ouvert, vu de trois quarts (provisoire dessiné, emplacement d'une illustration). */
function Chest() {
  return (
    <svg aria-hidden="true" viewBox="0 0 160 112" className={styles.chest}>
      <ellipse cx="80" cy="104" rx="66" ry="7" fill="rgb(30 18 8 / 0.35)" />
      {/* couvercle relevé */}
      <path
        d="M26 46V22c0-12 12-20 54-20s54 8 54 20v24z"
        fill="#7A4A26"
        stroke="#3E2C1C"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M34 44V24c0-8 10-14 46-14s46 6 46 14v20z" fill="#3A2416" />
      <path d="M58 4v42M102 4v42" stroke="#C9A24A" strokeWidth="6" />
      {/* or et fragments */}
      <path
        d="M30 52c10-12 24-10 32-6 8-8 22-8 30-2 10-6 26-4 38 8z"
        fill="#F2B53C"
        stroke="#3E2C1C"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="52" cy="46" r="5" fill="#FFE08A" stroke="#3E2C1C" strokeWidth="1.5" />
      <circle cx="96" cy="44" r="5" fill="#FFE08A" stroke="#3E2C1C" strokeWidth="1.5" />
      <path d="M74 34l6 8-6 8-6-8z" fill="#8C5BD6" stroke="#3E2C1C" strokeWidth="1.5" />
      <path d="M112 40l5 6-5 6-5-6z" fill="#3E7FD0" stroke="#3E2C1C" strokeWidth="1.5" />
      {/* caisse */}
      <path
        d="M22 52h116v42a6 6 0 0 1-6 6H28a6 6 0 0 1-6-6z"
        fill="#8A5530"
        stroke="#3E2C1C"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M22 66h116" stroke="#3E2C1C" strokeWidth="1.5" opacity=".5" />
      <path d="M56 52v48M104 52v48" stroke="#C9A24A" strokeWidth="7" />
      <path d="M56 52v48M104 52v48" stroke="#3E2C1C" strokeWidth="1" opacity=".6" />
      <rect
        x="70"
        y="58"
        width="20"
        height="22"
        rx="3"
        fill="#C9A24A"
        stroke="#3E2C1C"
        strokeWidth="2"
      />
      <circle cx="80" cy="67" r="3" fill="#3E2C1C" />
      <path d="M80 69v6" stroke="#3E2C1C" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

/** Bâtiment débloqué par le coffre : la vignette du modèle, sinon son emprise. */
function Unlocked({ id, label }: { id: string; label: string }) {
  const b = buildingById(id)
  const content = useContent()
  return (
    <div className={styles.unlock}>
      <span
        className={styles.disc}
        style={{ '--faction': `var(--kp-color-faction-${b.faction})` } as CSSProperties}
        aria-hidden="true"
      >
        <BuildingModel
          building={b}
          fallback={<span className={styles.initial}>{content.name(id)[0]}</span>}
        />
      </span>
      <span>
        <small>{label}</small>
        <strong>{content.name(id)}</strong>
      </span>
    </div>
  )
}

/**
 * Fragments gagnés pour un bâtiment : jeton, nom, et la jauge vers le niveau suivant où la
 * part gagnée pendant la run est en vert.
 */
function Spoil({
  id,
  gained,
  have,
  need,
}: {
  id: string
  gained: number
  have: number
  need: number
}) {
  const b = buildingById(id)
  const content = useContent()
  const e = useT().runEnd
  const name = content.name(id)
  const before = Math.max(0, have - gained)
  const pct = (n: number) => `${Math.min(100, (n / Math.max(1, need)) * 100)}%`
  return (
    <li className={styles.token} aria-label={e.fragmentsGained(name, gained, have, need)}>
      <span
        className={styles.disc}
        style={{ '--faction': `var(--kp-color-faction-${b.faction})` } as CSSProperties}
        aria-hidden="true"
      >
        <BuildingModel building={b} fallback={<span className={styles.initial}>{name[0]}</span>} />
        <span className={styles.gain}>+{gained}</span>
      </span>
      <span className={styles.tokenName} aria-hidden="true">
        {name}
      </span>
      <span className={styles.gauge} aria-hidden="true">
        <span className={styles.gaugeOld} style={{ width: pct(before) }} />
        <span className={styles.gaugeNew} style={{ left: pct(before), width: pct(gained) }} />
      </span>
    </li>
  )
}

/** Bouffées d'une colonne de fumée, décalées dans le temps pour former un panache continu. */
const PUFFS = [0, 1, 2, 3, 4] as const

/**
 * Fumée des ruines : une colonne au-dessus des bâtiments qui ont le plus frappé (les premiers
 * posés s'il n'y a pas eu de dégâts), en coordonnées de case pour suivre la taille du domaine.
 */
function Smoke({ run }: { run: RunSummary['run'] }) {
  const rank = (id: string) => run.damageByBuilding[id] ?? -run.buildings.length
  const picked = [...run.buildings]
    .sort((a, b) => rank(b.buildingId) - rank(a.buildingId))
    .filter((b, i, all) => all.findIndex((x) => x.buildingId === b.buildingId) === i)
    .slice(0, 4)
  return (
    <svg
      aria-hidden="true"
      className={styles.smoke}
      viewBox={`0 0 ${BOARD_WIDTH * 10} ${BOARD_HEIGHT * 10}`}
      preserveAspectRatio="none"
    >
      {picked.map((b, i) => {
        const cells = footprint(buildingById(b.buildingId).shape, b.origin, b.rotation)
        const x = (cells.reduce((s, c) => s + c.x, 0) / cells.length + 0.5) * 10
        const y = (cells.reduce((s, c) => s + c.y, 0) / cells.length + 0.5) * 10
        return (
          <g key={b.uid} transform={`translate(${x} ${y})`}>
            {PUFFS.map((k) => (
              <circle
                key={k}
                r="2.2"
                className={styles.puff}
                style={{ animationDelay: `${-(i * 0.9 + k * 1.4)}s` } as CSSProperties}
              />
            ))}
            <circle r="0.8" className={styles.ember} />
          </g>
        )
      })}
    </svg>
  )
}
