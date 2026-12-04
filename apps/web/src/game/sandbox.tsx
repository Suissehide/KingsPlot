'use client'

import {
  type Cell,
  type CombatResult,
  DEFAULT_RULES,
  type Placement,
  RESOURCES,
  type Rotation,
  type Side,
  STATUSES,
  simulateCombat,
} from '@kingsplot/engine'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  type FactionId,
  KingdomStandard,
  Panel,
  PlateButton,
  ResourceCounter,
  RibbonButton,
  RoundButton,
  Segmented,
  StatusPennant,
  SunTimer,
} from '@/ui/components'
import { River, WorldBackdrop } from '@/ui/world'
import { nextRotation, place, remove } from './board'
import { BoardView } from './board-view'
import { BuildingPreview } from './building-preview'
import { buildingById, FACTION_LABELS, playableBuildings, RESOURCE_LABELS } from './catalog'
import { describeEvent, STATUS_LABELS } from './labels'
import { Playback } from './playback'
import styles from './sandbox.module.css'

const TICK_MS = 100
const SPEEDS = [1, 2, 4] as const
const FACTIONS = Object.keys(FACTION_LABELS) as FactionId[]

type Boards = Record<Side, Placement[]>

const SHELVES: readonly { value: FactionId | 'all'; label: string }[] = [
  { value: 'all', label: `Tous (${playableBuildings.length})` },
  ...FACTIONS.map((f) => ({
    value: f,
    label: `${FACTION_LABELS[f]} (${playableBuildings.filter((b) => b.faction === f).length})`,
  })),
]

const KINGDOM_NAMES: Record<Side, string> = { A: 'Ton royaume', B: 'Adversaire' }

/**
 * Bac à sable de combat, mis en page comme l'écran de combat du design (combat.html) :
 * adversaire en haut, joueur en bas, rivière entre les deux, étendards à gauche, ressources à
 * droite. On pose des bâtiments sur les deux domaines, le moteur simule, le client rejoue.
 */
export function Sandbox() {
  const [boards, setBoards] = useState<Boards>({ A: [], B: [] })
  const [factions, setFactions] = useState<Record<Side, FactionId>>({ A: 'crown', B: 'elves' })
  const [selected, setSelected] = useState<string | undefined>(playableBuildings[0]?.id)
  const [shelf, setShelf] = useState<FactionId | 'all'>('all')
  const shown = useMemo(
    () => playableBuildings.filter((b) => shelf === 'all' || b.faction === shelf),
    [shelf],
  )
  const [rotation, setRotation] = useState<Rotation>(0)
  const [seed, setSeed] = useState(1)
  const [message, setMessage] = useState<string>()
  const nextUid = useRef(1)

  const [result, setResult] = useState<CombatResult>()
  const playback = useMemo(() => (result ? new Playback(result) : undefined), [result])
  const [tick, setTick] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1)

  const editing = !playback

  // Rotation au clavier (touche R), DESIGN.md §6
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'r' && event.key !== 'R') return
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement)
        return
      setRotation((r) => nextRotation(r))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Lecture du journal : le temps réel ne sert qu'à l'affichage, le combat est déjà simulé
  useEffect(() => {
    if (!playing || !playback) return
    let frame = 0
    let last = performance.now()
    const step = (now: number) => {
      const dt = now - last
      last = now
      setTick((t) => {
        const next = Math.min(t + (dt * speed) / TICK_MS, playback.totalTicks)
        if (next >= playback.totalTicks) setPlaying(false)
        return next
      })
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [playing, playback, speed])

  const placeOn = useCallback(
    (side: Side, origin: Cell) => {
      if (!selected) return
      const uid = `${side}-${nextUid.current}`
      const outcome = place(boards[side], { uid, buildingId: selected, origin, rotation })
      if (!outcome.ok) {
        setMessage(
          outcome.reason === 'overlap'
            ? 'Une case est déjà occupée.'
            : 'Le bâtiment dépasse du domaine.',
        )
        return
      }
      nextUid.current++
      setMessage(undefined)
      setBoards((b) => ({ ...b, [side]: outcome.placements }))
    },
    [boards, selected, rotation],
  )

  const removeFrom = (side: Side, uid: string) =>
    setBoards((b) => ({ ...b, [side]: remove(b[side], uid) }))

  const mirror = () =>
    setBoards((b) => ({ ...b, B: b.A.map((p) => ({ ...p, uid: p.uid.replace(/^A-/, 'B-') })) }))

  const startCombat = () => {
    if (boards.A.length === 0 || boards.B.length === 0) {
      setMessage('Pose au moins un bâtiment dans chaque domaine.')
      return
    }
    try {
      const combat = simulateCombat({
        seed,
        defs: buildingById,
        rules: { snapshotEveryTicks: 1 },
        a: { placements: boards.A },
        b: { placements: boards.B },
      })
      setMessage(undefined)
      setResult(combat)
      setTick(0)
      setPlaying(true)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error))
    }
  }

  const backToEdit = () => {
    setPlaying(false)
    setResult(undefined)
  }

  const frame = playback?.frame(tick)
  const nameOf = (uid: string) => {
    const side = uid.startsWith('B-') ? 'B' : 'A'
    const placement = boards[side].find((p) => p.uid === uid)
    return placement ? buildingById(placement.buildingId).name : uid
  }
  const endSeconds = DEFAULT_RULES.maxDurationSeconds
  const seconds = frame ? frame.tick / 10 : 0

  return (
    <div className={styles.screen}>
      <WorldBackdrop scene="combat" />
      <header className={styles.top}>
        {/* Le moteur n'a pas encore de mort subite : la nuit commence à la fin du combat */}
        <SunTimer seconds={seconds} suddenDeath={endSeconds} end={endSeconds} />
      </header>

      <main className={styles.field}>
        {(['B', 'A'] as const).map((side) => {
          const snapshot = frame?.kingdoms[side]
          return (
            <section
              key={side}
              className={side === 'A' ? styles.self : styles.opponent}
              aria-label={KINGDOM_NAMES[side]}
            >
              <div className={styles.standardSlot}>
                <KingdomStandard
                  faction={factions[side]}
                  name={KINGDOM_NAMES[side]}
                  hp={snapshot?.hp ?? 100}
                  maxHp={snapshot?.maxHp ?? 100}
                  armor={snapshot?.armor ?? 0}
                >
                  {snapshot &&
                    STATUSES.filter((s) => snapshot.statuses[s] > 0).map((s) => (
                      <StatusPennant
                        key={s}
                        status={s}
                        charges={snapshot.statuses[s]}
                        label={STATUS_LABELS[s]}
                      />
                    ))}
                  {snapshot && snapshot.stunMs > 0 && (
                    <StatusPennant
                      status="stun"
                      charges={Math.ceil(snapshot.stunMs / 1000)}
                      label="Étourdissement"
                    />
                  )}
                </KingdomStandard>
              </div>

              <div className={styles.domain}>
                <BoardView
                  placements={boards[side]}
                  selected={editing ? selected : undefined}
                  rotation={rotation}
                  flashes={frame?.flashes}
                  shortages={frame?.shortages}
                  impacts={frame?.impacts.filter((i) => i.target === side)}
                  onPlace={(cell) => placeOn(side, cell)}
                  onRemove={(uid) => removeFrom(side, uid)}
                  size={side === 'A' ? 'self' : 'opponent'}
                />
              </div>

              <ul className={styles.resources} aria-label="Ressources">
                {RESOURCES.map((r) => (
                  <li key={r}>
                    <ResourceCounter
                      resource={r}
                      amount={snapshot?.resources[r] ?? DEFAULT_RULES.startingStock[r]}
                      label={RESOURCE_LABELS[r]}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
        <River className={styles.river} />
      </main>

      {editing ? (
        <aside className={styles.side}>
          <Panel title="Bâtiments">
            <p className={styles.hint}>
              Choisis un bâtiment puis une case. <kbd>R</kbd> pour pivoter ({rotation * 90}°), clic
              sur un bâtiment posé pour le retirer.
            </p>
            <Segmented label="Faction" options={SHELVES} value={shelf} onChange={setShelf} />
            <ul className={styles.buildingList}>
              {shown.map((b) => (
                <li key={b.id}>
                  <button
                    type="button"
                    aria-pressed={b.id === selected}
                    className={b.id === selected ? styles.buildingOn : styles.building}
                    onClick={() => setSelected(b.id)}
                  >
                    <span
                      className={styles.swatch}
                      style={{ background: `var(--kp-color-faction-${b.faction})` }}
                    />
                    <span className={styles.buildingName}>{b.name}</span>
                    <span className={styles.shape}>{b.shape}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
          {selected && (
            <BuildingPreview
              building={buildingById(selected)}
              hint="Clic pour poser · R pour pivoter"
            />
          )}
          <Panel title="Combat">
            {(['A', 'B'] as const).map((side) => (
              <label key={side} className={styles.field2}>
                Faction de {side === 'A' ? 'ton royaume' : "l'adversaire"}
                <select
                  value={factions[side]}
                  onChange={(e) =>
                    setFactions((f) => ({ ...f, [side]: e.target.value as FactionId }))
                  }
                >
                  {FACTIONS.map((f) => (
                    <option key={f} value={f}>
                      {FACTION_LABELS[f]}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label className={styles.field2}>
              Seed
              <input
                type="number"
                value={seed}
                min={0}
                onChange={(e) => setSeed(Number(e.target.value) || 0)}
              />
            </label>
            <div className={styles.actions}>
              <PlateButton small onClick={mirror}>
                Copier mon royaume
              </PlateButton>
              <PlateButton small intent="danger" onClick={() => setBoards({ A: [], B: [] })}>
                Tout vider
              </PlateButton>
            </div>
          </Panel>
          <div className={styles.sticky}>
            <RibbonButton icon="sword" onClick={startCombat}>
              Combattre
            </RibbonButton>
            {message && (
              <p className={styles.message} role="alert">
                {message}
              </p>
            )}
          </div>
        </aside>
      ) : (
        playback &&
        frame &&
        result && (
          <aside className={styles.side}>
            {frame.finished && (
              <p className={styles.outcome}>
                {result.winner === 'draw'
                  ? 'Égalité'
                  : result.winner === 'A'
                    ? 'Victoire'
                    : 'Le royaume est tombé'}
                {result.reason === 'timeout' && <small> (temps écoulé)</small>}
              </p>
            )}
            <Panel title="Journal">
              <ol className={styles.log}>
                {frame.log.map((event, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: journal en lecture seule, recalculé à chaque image
                  <li key={i}>{describeEvent(event, nameOf)}</li>
                ))}
              </ol>
            </Panel>
            <PlateButton icon="back" onClick={backToEdit}>
              Modifier les royaumes
            </PlateButton>
          </aside>
        )
      )}

      {playback && frame && (
        <footer className={styles.controls}>
          <RoundButton
            icon={playing ? 'pause' : 'play'}
            label={playing ? 'Pause' : frame.finished ? 'Rejouer' : 'Lecture'}
            onClick={() => {
              if (frame.finished) setTick(0)
              setPlaying((p) => !p)
            }}
          />
          {SPEEDS.map((s) => (
            <RoundButton
              key={s}
              label={`Vitesse ×${s}`}
              active={s === speed}
              onClick={() => setSpeed(s)}
            >
              ×{s}
            </RoundButton>
          ))}
          <RoundButton
            icon="skip"
            label="Passer"
            onClick={() => {
              setPlaying(false)
              setTick(playback.totalTicks)
            }}
          />
          <input
            className={styles.scrub}
            type="range"
            aria-label="Position dans le combat"
            min={0}
            max={playback.totalTicks}
            value={Math.floor(tick)}
            onChange={(e) => {
              setPlaying(false)
              setTick(Number(e.target.value))
            }}
          />
        </footer>
      )}
    </div>
  )
}
