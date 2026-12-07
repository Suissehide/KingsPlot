'use client'

import {
  type CombatResult,
  DEFAULT_RULES,
  type Placement,
  RESOURCES,
  type Side,
  STATUSES,
} from '@kingsplot/engine'
import { type CSSProperties, type ReactNode, useEffect, useMemo, useState } from 'react'
import { useContent, useT } from '@/i18n'
import {
  ArmorShield,
  CombatClock,
  type FactionId,
  HpBar,
  ResourceCounter,
  RoundButton,
} from '@/ui/components'
import { SpriteSymbol } from '@/ui/icon'
import { WorldBackdrop } from '@/ui/world'
import { BoardView } from './board-view'
import { CombatLog } from './combat-log'
import styles from './combat-view.module.css'
import { describeEvent } from './labels'
import { Playback } from './playback'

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
 * Lecture d'un combat déjà simulé : les deux domaines face à face (joueur à gauche,
 * adversaire à droite ; empilés sur écran étroit), bandeau des PV avec le chrono au centre,
 * journal flottant en bas à droite, commandes de lecture en bas à gauche. Le temps réel ne sert qu'à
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
  /** Bouton posé en haut à droite (menu pause). */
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
  const { names, owners } = useMemo(() => {
    const names = new Map<string, string>()
    const owners = new Map<string, Side>()
    for (const side of ['A', 'B'] as const) {
      for (const p of sides[side].placements) {
        names.set(p.uid, content.name(p.buildingId))
        owners.set(p.uid, side)
      }
    }
    return { names, owners }
  }, [sides, content])
  const nameOf = (uid: string) =>
    uid === '__kingdom__' ? t.combat.relics : (names.get(uid) ?? uid)
  const ownerOf = (uid: string) => owners.get(uid)
  const endSeconds = DEFAULT_RULES.maxDurationSeconds
  const lines = frame.log.map((event) => describeEvent(event, nameOf, t, ownerOf))
  const sameFaction = sides.A.faction === sides.B.faction
  const sideColors: Record<Side, string> = {
    A: factionInk(sides.A.faction),
    B: sameFaction ? 'var(--kp-color-action-primary)' : factionInk(sides.B.faction),
  }

  return (
    <div className={styles.screen}>
      <WorldBackdrop scene="combat" />

      <header className={styles.band}>
        {(['A', 'B'] as const).map((side) => {
          const snapshot = frame.kingdoms[side]
          return (
            <Champion
              key={side}
              side={side}
              view={sides[side]}
              hp={snapshot.hp}
              maxHp={snapshot.maxHp}
              armor={snapshot.armor}
            >
              {STATUSES.filter((s) => snapshot.statuses[s] > 0).map((s) => (
                <StatusChip
                  key={s}
                  status={s}
                  charges={snapshot.statuses[s]}
                  label={t.labels.statuses[s]}
                />
              ))}
              {snapshot.stunMs > 0 && (
                <StatusChip
                  status="stun"
                  charges={Math.ceil(snapshot.stunMs / 1000)}
                  label={t.labels.statuses.stun}
                />
              )}
            </Champion>
          )
        })}
        <div className={styles.clockSlot}>
          <CombatClock seconds={frame.tick / 10} end={endSeconds} />
        </div>
      </header>

      <main className={styles.field}>
        {(['A', 'B'] as const).map((side) => {
          const snapshot = frame.kingdoms[side]
          return (
            <section
              key={side}
              className={side === 'A' ? styles.self : styles.opponent}
              aria-label={sides[side].name}
            >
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
      </main>

      <CombatLog lines={lines} sideColors={sideColors} className={styles.log} />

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

      {aside && <div className={styles.aside}>{aside}</div>}
    </div>
  )
}

/** Couleur d'encre lisible sur parchemin pour les noms d'un royaume dans le journal. */
function factionInk(faction: FactionId) {
  return `color-mix(in srgb, var(--kp-color-faction-${faction}) 80%, #2b2118)`
}

/**
 * Un royaume dans le bandeau du haut : blason, nom, PV et Armure. Le joueur à gauche, sa
 * barre se vide en partant du chrono ; l'adversaire en miroir à droite.
 */
function Champion({
  side,
  view,
  hp,
  maxHp,
  armor,
  children,
}: {
  side: Side
  view: CombatSideView
  hp: number
  maxHp: number
  armor: number
  children?: ReactNode
}) {
  return (
    <div
      className={side === 'A' ? styles.championSelf : styles.championOpponent}
      style={{ '--faction': `var(--kp-color-faction-${view.faction})` } as CSSProperties}
    >
      <span className={styles.crest}>
        <SpriteSymbol id={`banner-${view.faction}`} width={40} />
      </span>
      <div className={styles.championBody}>
        <div className={styles.championLine}>
          <span className={styles.championName}>{view.name}</span>
          <ArmorShield value={armor} size={26} />
        </div>
        <HpBar hp={hp} maxHp={maxHp} width="100%" mirrored={side === 'B'} />
        <div className={styles.statuses}>{children}</div>
      </div>
    </div>
  )
}

/** Statut actif : petite pastille à la couleur du statut, avec ses charges. */
function StatusChip({
  status,
  charges,
  label,
}: {
  status: string
  charges: number
  label: string
}) {
  return (
    <span
      className={styles.statusChip}
      style={{ '--status': `var(--kp-color-status-${status})` } as CSSProperties}
    >
      {label} <b>{charges}</b>
    </span>
  )
}
