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
  type FactionId,
  KingdomStandard,
  Panel,
  ResourceCounter,
  RoundButton,
  StatusPennant,
  SunTimer,
} from '@/ui/components'
import { SpriteSymbol } from '@/ui/icon'
import { cx } from '@/ui/kit'
import { River, WorldBackdrop } from '@/ui/world'
import { BoardView } from './board-view'
import { describeEvent } from './labels'
import { Playback } from './playback'
import styles from './sandbox.module.css'

const TICK_MS = 100
/** Temps laissé au verdict (Victoire, Défaite) avant l'écran de résultat, en ms. */
const VERDICT_MS = 1400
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
  reducedMotion = false,
  paused = false,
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

  const calm = useCalm(reducedMotion)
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
  const cooldowns = playback.cooldowns(tick)
  const winner = finished ? result.winner : undefined

  return (
    <div className={styles.screen}>
      <WorldBackdrop scene="combat" />
      <header className={styles.top}>
        <SunTimer seconds={frame.tick / 10} suddenDeath={endSeconds} end={endSeconds} />
      </header>

      <main className={styles.field}>
        {(['B', 'A'] as const).map((side) => {
          const snapshot = frame.kingdoms[side]
          const hit = frame.hits[side]
          const fresh = hit.age !== undefined && hit.age < 3
          return (
            <section
              key={side}
              className={cx(
                side === 'A' ? styles.self : styles.opponent,
                winner && winner !== 'draw' && (winner === side ? styles.won : styles.fallen),
              )}
              aria-label={sides[side].name}
            >
              <div
                className={styles.standardSlot}
                style={calm || !fresh ? undefined : shake(hit.age ?? 0, hit.crit ? 7 : 4)}
              >
                <KingdomStandard
                  faction={sides[side].faction}
                  name={sides[side].name}
                  hp={snapshot.hp}
                  maxHp={snapshot.maxHp}
                  armor={snapshot.armor}
                  trailHp={hit.trailHp}
                  armorHit={fresh && hit.absorbed}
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
              <div
                className={styles.domain}
                style={calm || !fresh || !hit.crit ? undefined : shake(hit.age ?? 0, 3)}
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
        <div className={styles.front}>
          <River className={styles.river} />
          <BalanceGauge
            self={frame.kingdoms.A}
            foe={frame.kingdoms.B}
            factions={{ self: sides.A.faction, foe: sides.B.faction }}
            winner={winner}
          />
        </div>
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
  return {
    transform: `translate(${(Math.sin(age * 9) * amplitude * k).toFixed(1)}px, ${(Math.cos(age * 13) * amplitude * 0.4 * k).toFixed(1)}px)`,
  }
}

/**
 * Rapport de force posé sur la rivière : la part de PV restante de chaque royaume, en tir à la
 * corde. Le nœud penche vers celui qui perd ; à la fin, le verdict remplace la phrase.
 */
function BalanceGauge({
  self,
  foe,
  factions,
  winner,
}: {
  self: { hp: number; maxHp: number }
  foe: { hp: number; maxHp: number }
  factions: { self: FactionId; foe: FactionId }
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
      <span className={styles.balanceText}>{text}</span>
      <span className={styles.balanceRow}>
        <span className={styles.balanceEnd}>
          <SpriteSymbol id={`banner-${factions.self}`} width={18} />
          {a}&nbsp;%
        </span>
        <span
          className={styles.balanceBar}
          style={
            {
              '--split': `${split}%`,
              '--self': `var(--kp-color-faction-${factions.self})`,
              // Même faction des deux côtés : l'adversaire passe en neutre pour rester lisible
              '--foe': `var(--kp-color-faction-${factions.foe === factions.self ? 'neutral' : factions.foe})`,
            } as CSSProperties
          }
        >
          <span className={styles.balanceKnot} />
        </span>
        <span className={styles.balanceEnd}>
          {b}&nbsp;%
          <SpriteSymbol id={`banner-${factions.foe}`} width={18} />
        </span>
      </span>
    </div>
  )
}
