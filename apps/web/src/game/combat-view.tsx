'use client'

import {
  type CombatResult,
  DEFAULT_RULES,
  type Placement,
  RESOURCES,
  type Side,
  STATUSES,
} from '@kingsplot/engine'
import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useContent, useT } from '@/i18n'
import { sfx } from '@/lib/sfx'
import {
  ArmorShield,
  CombatClock,
  type FactionId,
  HpBar,
  ResourceCounter,
  RoundButton,
} from '@/ui/components'
import { SpriteSymbol } from '@/ui/icon'
import { cx } from '@/ui/kit'
import { WorldBackdrop } from '@/ui/world'
import { BoardView } from './board-view'
import { CombatLog } from './combat-log'
import { combatCues, verdictCue } from './combat-sound'
import styles from './combat-view.module.css'
import { describeEvent } from './labels'
import { type HitState, Playback } from './playback'

const TICK_MS = 100
/** Temps laissé au verdict (Victoire, Défaite) avant l'écran de résultat, en ms. */
const VERDICT_MS = 1400
/** Temps d'arrêt sur un coup critique, en ms réelles, selon la vitesse (aucun en ×4). */
const HIT_STOP_MS: Record<number, number> = { 1: 90, 2: 55 }
/** Saut de lecture au-delà duquel on ne rejoue pas les bruitages (Passer, retour au début). */
const SOUND_JUMP_TICKS = 12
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
  reducedMotion = false,
  paused = false,
  muted = false,
  onMute,
  onFinished,
  aside,
}: {
  result: CombatResult
  sides: Record<Side, CombatSideView>
  speed: CombatSpeed
  onSpeed: (speed: CombatSpeed) => void
  damageNumbers?: boolean
  /** Pas de secousses (option ou réglage du système). */
  reducedMotion?: boolean
  /** Pause imposée de l'extérieur (menu pause ouvert). */
  paused?: boolean
  /** Bruitages coupés ; `onMute` ajoute le bouton qui les coupe ou les rétablit. */
  muted?: boolean
  onMute?: (muted: boolean) => void
  onFinished?: () => void
  /** Bouton posé en haut à droite (menu pause). */
  aside?: ReactNode
}) {
  const playback = useMemo(() => new Playback(result), [result])
  const [tick, setTick] = useState(0)
  const [playing, setPlaying] = useState(true)
  const running = playing && !paused

  const calm = useCalm(reducedMotion)
  const tickRef = useRef(0)
  tickRef.current = tick

  useEffect(() => {
    if (!running) return
    let frame = 0
    let last = performance.now()
    let frozenUntil = 0
    const stop = calm ? 0 : (HIT_STOP_MS[speed] ?? 0)
    const step = (now: number) => {
      const dt = now - last
      last = now
      if (now >= frozenUntil) {
        const from = tickRef.current
        let next = Math.min(from + (dt * speed) / TICK_MS, playback.totalTicks)
        // Temps d'arrêt : la lecture se fige un instant sur un coup critique
        if (stop > 0) {
          const crit = playback.critTicks.find((c) => c > from && c <= next)
          if (crit !== undefined) {
            next = crit
            frozenUntil = now + stop
          }
        }
        tickRef.current = next
        setTick(next)
      }
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [running, playback, speed, calm])

  const frame = playback.frame(tick)
  const finished = frame.finished

  // Bruitages : les événements lus depuis l'image précédente ; cor au début, fanfare à la fin
  const heard = useRef(-1)
  const buildingOf = useMemo(() => {
    const ids = new Map(
      [...sides.A.placements, ...sides.B.placements].map((p) => [p.uid, p.buildingId]),
    )
    return (uid: string) => ids.get(uid)
  }, [sides])
  useEffect(() => {
    // Le cor attend que l'étendard ait découvert le champ de bataille
    if (heard.current < 0 && !running) return
    const now = frame.tick
    const prev = heard.current
    heard.current = now
    if (now === prev) return
    if (now < prev || prev < 0) {
      if (now === 0) sfx.play('start')
      return
    }
    const events =
      now - prev > SOUND_JUMP_TICKS
        ? // Passer : seulement le dénouement
          playback.eventsBetween(now - 1, now).filter((e) => e.type === 'combatEnd')
        : playback.eventsBetween(prev, now)
    for (const { cue, ...options } of combatCues(events, frame.kingdoms, buildingOf)) {
      sfx.play(cue, options)
    }
    if (now >= playback.totalTicks) {
      const winner = result.winner
      window.setTimeout(() => sfx.play(verdictCue(winner)), winner === 'draw' ? 0 : 550)
    }
  }, [frame.tick, frame.kingdoms, playback, result.winner, running, buildingOf])

  useEffect(() => {
    if (!finished) return
    setPlaying(false)
    // Le verdict s'affiche un instant sur le champ de bataille avant l'écran de résultat
    const timer = window.setTimeout(() => onFinished?.(), calm ? 0 : VERDICT_MS)
    return () => window.clearTimeout(timer)
  }, [finished, onFinished, calm])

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
  const cooldowns = playback.cooldowns(tick)
  const winner = finished ? result.winner : undefined
  const outcome = (side: Side) =>
    winner && winner !== 'draw' ? (winner === side ? 'won' : 'fallen') : undefined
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
          const hit = frame.hits[side]
          const fresh = hit.age !== undefined && hit.age < 3
          return (
            <Champion
              key={side}
              side={side}
              view={sides[side]}
              hp={snapshot.hp}
              maxHp={snapshot.maxHp}
              armor={snapshot.armor}
              trailHp={finished ? snapshot.hp : hit.trailHp}
              armorHit={fresh && hit.absorbed}
              outcome={outcome(side)}
              style={calm || !fresh ? undefined : shake(hit.age ?? 0, hit.crit ? 6 : 3)}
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
        <BalanceGauge
          self={frame.kingdoms.A}
          foe={frame.kingdoms.B}
          colors={{ self: sides.A.faction, foe: sameFaction ? 'neutral' : sides.B.faction }}
          winner={winner}
        />
      </header>

      <main className={styles.field}>
        {(['A', 'B'] as const).map((side) => {
          const snapshot = frame.kingdoms[side]
          const hit = frame.hits[side]
          const crit = hit.crit && hit.age !== undefined && hit.age < 3
          const state = outcome(side)
          return (
            <section
              key={side}
              className={cx(side === 'A' ? styles.self : styles.opponent, state && styles[state])}
              aria-label={sides[side].name}
            >
              <div
                className={styles.domain}
                style={calm || !crit ? undefined : shake(hit.age ?? 0, 3)}
              >
                <BoardView
                  placements={sides[side].placements}
                  rotation={0}
                  flashes={frame.flashes}
                  shortages={frame.shortages}
                  impacts={
                    damageNumbers && !finished ? frame.impacts.filter((i) => i.target === side) : []
                  }
                  cooldowns={cooldowns}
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

      {!calm && <ImpactOverlay hits={frame.hits} finished={finished} winner={winner} />}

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
        {onMute && (
          <RoundButton
            icon="sound"
            label={muted ? t.combat.unmute : t.combat.mute}
            className={cx(muted && styles.muted)}
            onClick={() => onMute(!muted)}
          />
        )}
      </footer>

      {aside && <div className={styles.aside}>{aside}</div>}
    </div>
  )
}

/**
 * Retours plein écran d'un coup : bords rougis quand ton royaume encaisse, éclair blanc sur un
 * critique, flash du coup de grâce. Tout est calculé depuis le temps de lecture.
 */
function ImpactOverlay({
  hits,
  finished,
  winner,
}: {
  hits: Record<Side, HitState>
  finished: boolean
  winner?: Side | 'draw'
}) {
  const fade = (age: number | undefined, span: number) =>
    age === undefined ? 0 : Math.max(0, 1 - age / span)
  const self = hits.A
  const hurt = fade(self.age, 4) * (self.crit ? 0.95 : 0.55)
  const flash = Math.max(
    hits.A.crit ? fade(hits.A.age, 1.5) : 0,
    hits.B.crit ? fade(hits.B.age, 1.5) : 0,
  )
  return (
    <>
      <div aria-hidden="true" className={styles.hurtVignette} style={{ opacity: hurt }} />
      <div aria-hidden="true" className={styles.critFlash} style={{ opacity: flash * 0.22 }} />
      {finished && winner && winner !== 'draw' && (
        <div
          aria-hidden="true"
          className={cx(
            styles.finalBlow,
            winner === 'A' ? styles.finalBlowWon : styles.finalBlowLost,
          )}
        />
      )}
    </>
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
  trailHp,
  armorHit,
  outcome,
  style,
  children,
}: {
  side: Side
  view: CombatSideView
  hp: number
  maxHp: number
  armor: number
  trailHp: number
  /** L'Armure vient d'encaisser un coup : le bouclier tressaute. */
  armorHit: boolean
  outcome?: 'won' | 'fallen'
  /** Secousse quand le royaume est touché. */
  style?: CSSProperties
  children?: ReactNode
}) {
  return (
    <div
      className={cx(
        side === 'A' ? styles.championSelf : styles.championOpponent,
        outcome && styles[`champion_${outcome}`],
      )}
      style={{ '--faction': `var(--kp-color-faction-${view.faction})`, ...style } as CSSProperties}
    >
      <span className={styles.crest}>
        <SpriteSymbol id={`banner-${view.faction}`} width={40} />
      </span>
      <div className={styles.championBody}>
        <span className={styles.championName}>{view.name}</span>
        {/* Bouclier d'Armure au bout de la barre de PV, côté chrono */}
        <div className={styles.vitals}>
          <HpBar hp={hp} maxHp={maxHp} width="100%" mirrored={side === 'B'} trailHp={trailHp} />
          <ArmorShield
            value={armor}
            size={40}
            className={cx(styles.shield, armorHit && styles.shieldHit)}
          />
        </div>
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

/** Respecte l'option « Réduire les animations » et le réglage du système. */
function useCalm(option: boolean): boolean {
  const [system, setSystem] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    setSystem(query.matches)
    const onChange = () => setSystem(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  return option || system
}

/** Secousse amortie après un coup, calculée depuis le temps de lecture (pause et vitesse comprises). */
function shake(age: number, amplitude: number): CSSProperties {
  const k = Math.max(0, 1 - age / 3)
  const x = Math.sin(age * 9) * amplitude * k
  const y = Math.cos(age * 13) * amplitude * 0.4 * k
  return { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` }
}

/**
 * Rapport de force sous le chrono : la part de PV restante de chaque royaume, en tir à la corde
 * (joueur à gauche, adversaire à droite, comme le bandeau). Le nœud glisse vers celui qui perd ;
 * à la fin, le verdict remplace la phrase.
 */
function BalanceGauge({
  self,
  foe,
  colors,
  winner,
}: {
  self: { hp: number; maxHp: number }
  foe: { hp: number; maxHp: number }
  colors: { self: FactionId; foe: FactionId | 'neutral' }
  winner?: Side | 'draw'
}) {
  const t = useT()
  const pct = (k: { hp: number; maxHp: number }) =>
    Math.max(0, Math.round((100 * k.hp) / Math.max(1, k.maxHp)))
  const a = pct(self)
  const b = pct(foe)
  const split = Math.max(4, Math.min(96, 50 + (a - b) / 2))
  const lead = a - b
  const mood = winner
    ? winner === 'A'
      ? 'won'
      : winner === 'B'
        ? 'lost'
        : 'even'
    : lead >= 5
      ? 'ahead'
      : lead <= -5
        ? 'behind'
        : 'even'
  const text = winner
    ? winner === 'A'
      ? t.combat.won
      : winner === 'B'
        ? t.combat.lost
        : t.combat.draw
    : t.combat[mood as 'ahead' | 'behind' | 'even']
  return (
    <div
      role="img"
      aria-label={`${text}. ${t.combat.balance(a, b)}`}
      className={cx(styles.balance, styles[`balance_${mood}`], winner && styles.verdict)}
    >
      <span
        className={styles.balanceBar}
        style={
          {
            '--split': `${split}%`,
            '--self': `var(--kp-color-faction-${colors.self})`,
            '--foe': `var(--kp-color-faction-${colors.foe})`,
          } as CSSProperties
        }
      >
        <span className={styles.balanceKnot} />
      </span>
      <span className={styles.balanceText}>{text}</span>
    </div>
  )
}
