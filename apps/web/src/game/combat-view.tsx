'use client'

import {
  type CombatResult,
  DEFAULT_RULES,
  type Placement,
  RESOURCES,
  type Side,
  STATUSES,
} from '@kingsplot/engine'
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { useContent, useT } from '@/i18n'
import {
  type FactionId,
  KingdomStandard,
  Panel,
  ResourceCounter,
  RoundButton,
  StatusPennant,
  SunTimer,
} from '@/ui/components'
import { River, WorldBackdrop } from '@/ui/world'
import { BoardView } from './board-view'
import { describeEvent } from './labels'
import { Playback } from './playback'
import styles from './sandbox.module.css'

const TICK_MS = 100
export const COMBAT_SPEEDS = [1, 2, 4] as const
export type CombatSpeed = (typeof COMBAT_SPEEDS)[number]

export interface CombatSideView {
  name: string
  faction: FactionId
  placements: readonly Placement[]
  /** Sol des cases (parcelles du joueur), voir BoardView. */
  ground?: ReadonlyMap<string, { terrain: string; color: string }>
}

const noop = () => {}

/**
 * Lecture d'un combat déjà simulé (maquette combat.html) : adversaire en haut, joueur en bas,
 * journal à droite, commandes de lecture en bas à gauche. Le temps réel ne sert qu'à
 * l'affichage ; `onFinished` est appelé quand la lecture atteint la fin.
 */
export function CombatView({
  result,
  sides,
  speed,
  onSpeed,
  damageNumbers = true,
  paused = false,
  onFinished,
  aside,
}: {
  result: CombatResult
  sides: Record<Side, CombatSideView>
  speed: CombatSpeed
  onSpeed: (speed: CombatSpeed) => void
  damageNumbers?: boolean
  /** Pause imposée de l'extérieur (menu pause ouvert). */
  paused?: boolean
  onFinished?: () => void
  /** Contenu ajouté sous le journal (résultat, boutons). */
  aside?: ReactNode
}) {
  const playback = useMemo(() => new Playback(result), [result])
  const [tick, setTick] = useState(0)
  const [playing, setPlaying] = useState(true)
  const running = playing && !paused

  useEffect(() => {
    if (!running) return
    let frame = 0
    let last = performance.now()
    const step = (now: number) => {
      const dt = now - last
      last = now
      setTick((t) => Math.min(t + (dt * speed) / TICK_MS, playback.totalTicks))
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [running, playback, speed])

  const frame = playback.frame(tick)
  const finished = frame.finished

  useEffect(() => {
    if (finished) {
      setPlaying(false)
      onFinished?.()
    }
  }, [finished, onFinished])

  // Espace : pause ; F : vitesse suivante ; S : passer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused) return
      if (e.key === ' ') {
        e.preventDefault()
        setPlaying((p) => !p)
      } else if (e.key === 'f' || e.key === 'F') {
        onSpeed(COMBAT_SPEEDS[(COMBAT_SPEEDS.indexOf(speed) + 1) % COMBAT_SPEEDS.length] ?? 1)
      } else if (e.key === 's' || e.key === 'S') {
        setTick(playback.totalTicks)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [paused, speed, onSpeed, playback])

  const t = useT()
  const content = useContent()
  const names = useMemo(() => {
    const map = new Map<string, string>()
    for (const side of ['A', 'B'] as const) {
      for (const p of sides[side].placements) map.set(p.uid, content.name(p.buildingId))
    }
    return map
  }, [sides, content])
  const nameOf = (uid: string) =>
    uid === '__kingdom__' ? t.combat.relics : (names.get(uid) ?? uid)
  const endSeconds = DEFAULT_RULES.maxDurationSeconds

  return (
    <div className={styles.screen}>
      <WorldBackdrop scene="combat" />
      <header className={styles.top}>
        <SunTimer seconds={frame.tick / 10} suddenDeath={endSeconds} end={endSeconds} />
      </header>

      <main className={styles.field}>
        {(['B', 'A'] as const).map((side) => {
          const snapshot = frame.kingdoms[side]
          return (
            <section
              key={side}
              className={side === 'A' ? styles.self : styles.opponent}
              aria-label={sides[side].name}
            >
              <div className={styles.standardSlot}>
                <KingdomStandard
                  faction={sides[side].faction}
                  name={sides[side].name}
                  hp={snapshot.hp}
                  maxHp={snapshot.maxHp}
                  armor={snapshot.armor}
                >
                  {STATUSES.filter((s) => snapshot.statuses[s] > 0).map((s) => (
                    <StatusPennant
                      key={s}
                      status={s}
                      charges={snapshot.statuses[s]}
                      label={t.labels.statuses[s]}
                    />
                  ))}
                  {snapshot.stunMs > 0 && (
                    <StatusPennant
                      status="stun"
                      charges={Math.ceil(snapshot.stunMs / 1000)}
                      label={t.labels.statuses.stun}
                    />
                  )}
                </KingdomStandard>
              </div>
              <div className={styles.domain}>
                <BoardView
                  placements={sides[side].placements}
                  rotation={0}
                  flashes={frame.flashes}
                  shortages={frame.shortages}
                  impacts={damageNumbers ? frame.impacts.filter((i) => i.target === side) : []}
                  onPlace={noop}
                  onRemove={noop}
                  size={side === 'A' ? 'self' : 'opponent'}
                  ground={sides[side].ground}
                />
              </div>
              <ul className={styles.resources} aria-label={t.combat.resources}>
                {RESOURCES.map((r) => (
                  <li key={r}>
                    <ResourceCounter
                      resource={r}
                      amount={snapshot.resources[r]}
                      label={t.labels.resources[r]}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
        <River className={styles.river} />
      </main>

      <aside className={styles.side}>
        <Panel title={t.combat.log}>
          <ol className={styles.log}>
            {frame.log.map((event, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: journal en lecture seule, recalculé à chaque image
              <li key={i}>{describeEvent(event, nameOf, t)}</li>
            ))}
          </ol>
        </Panel>
        {aside}
      </aside>

      <footer className={styles.controls}>
        <RoundButton
          icon={playing ? 'pause' : 'play'}
          label={playing ? t.combat.pause : finished ? t.combat.replay : t.combat.play}
          onClick={() => {
            if (finished) setTick(0)
            setPlaying((p) => !p)
          }}
        />
        {COMBAT_SPEEDS.map((s) => (
          <RoundButton
            key={s}
            label={t.combat.speed(s)}
            active={s === speed}
            onClick={() => onSpeed(s)}
          >
            ×{s}
          </RoundButton>
        ))}
        <RoundButton
          icon="skip"
          label={t.combat.skip}
          onClick={() => setTick(playback.totalTicks)}
        />
      </footer>
    </div>
  )
}
