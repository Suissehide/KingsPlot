'use client'

import type { Building } from '@kingsplot/data'
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  type Cell,
  type CombatResult,
  type KingdomSnapshot,
  type Placement,
  RESOURCES,
  type Rotation,
  type Side,
  STATUSES,
  simulateCombat,
} from '@kingsplot/engine'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { cellIndex, nextRotation, occupancy, place, preview, remove } from './board'
import {
  buildingById,
  FACTION_LABELS,
  playableBuildings,
  RESOURCE_LABELS,
  TRIGGER_COLORS,
  TRIGGER_LABELS,
} from './catalog'
import { describeEvent, SIDE_LABELS, STATUS_LABELS } from './labels'
import { type BuildingFlash, Playback } from './playback'
import styles from './sandbox.module.css'

const TICK_MS = 100
const SPEEDS = [1, 2, 4] as const

type Boards = Record<Side, Placement[]>

/**
 * Bac à sable de combat (rendu 2D provisoire du jalon M2) : on pose des bâtiments sur deux
 * plateaux, puis le moteur simule le combat et le client rejoue le journal.
 */
export function Sandbox() {
  const [boards, setBoards] = useState<Boards>({ A: [], B: [] })
  const [selected, setSelected] = useState<string | undefined>(playableBuildings[0]?.id)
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

  // Rotation au clavier (touche R), comme prévu dans l'architecture
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'r' && event.key !== 'R') return
      if (event.target instanceof HTMLInputElement) return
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
            : 'Le bâtiment dépasse du plateau.',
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
    setBoards((b) => ({
      ...b,
      B: b.A.map((p) => ({ ...p, uid: p.uid.replace(/^A-/, 'B-') })),
    }))

  const startCombat = () => {
    if (boards.A.length === 0 || boards.B.length === 0) {
      setMessage('Pose au moins un bâtiment de chaque côté.')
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

  return (
    <div className={styles.layout}>
      <aside className={styles.palette} aria-label="Bâtiments">
        <h2>Bâtiments</h2>
        <p className={styles.hint}>
          Choisis un bâtiment, puis clique sur une case. <kbd>R</kbd> pour pivoter, clic sur un
          bâtiment posé pour le retirer.
        </p>
        <div className={styles.rotation}>
          Rotation : {rotation * 90}°{' '}
          <button type="button" onClick={() => setRotation((r) => nextRotation(r))}>
            Pivoter
          </button>
        </div>
        <ul className={styles.legend}>
          {(Object.keys(TRIGGER_LABELS) as (keyof typeof TRIGGER_LABELS)[]).map((t) => (
            <li key={t}>
              <span className={styles.swatch} style={{ background: TRIGGER_COLORS[t] }} />
              {TRIGGER_LABELS[t]}
            </li>
          ))}
        </ul>
        <ul className={styles.buildingList}>
          {playableBuildings.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                className={b.id === selected ? styles.buildingSelected : styles.building}
                onClick={() => setSelected(b.id)}
                disabled={!editing}
              >
                <span className={styles.swatch} style={{ background: TRIGGER_COLORS[b.trigger] }} />
                <span className={styles.buildingName}>{b.name}</span>
                <span className={styles.shape}>{b.shape}</span>
              </button>
            </li>
          ))}
        </ul>
        {selected && <BuildingCard building={buildingById(selected)} />}
      </aside>

      <section className={styles.arena}>
        {(['B', 'A'] as const).map((side) => (
          <div key={side} className={styles.kingdom}>
            <KingdomHeader side={side} snapshot={frame?.kingdoms[side]} />
            <BoardView
              placements={boards[side]}
              selected={editing ? selected : undefined}
              rotation={rotation}
              flashes={frame?.flashes}
              onPlace={(cell) => placeOn(side, cell)}
              onRemove={(uid) => removeFrom(side, uid)}
            />
            {editing && (
              <div className={styles.boardActions}>
                <button type="button" onClick={() => setBoards((b) => ({ ...b, [side]: [] }))}>
                  Vider
                </button>
                {side === 'B' && (
                  <button type="button" onClick={mirror}>
                    Copier mon royaume
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </section>

      <aside className={styles.controls} aria-label="Combat">
        <h2>Combat</h2>
        {editing ? (
          <>
            <label className={styles.seed}>
              Seed{' '}
              <input
                type="number"
                value={seed}
                min={0}
                onChange={(e) => setSeed(Number(e.target.value) || 0)}
              />
            </label>
            <button type="button" className={styles.primary} onClick={startCombat}>
              Lancer le combat
            </button>
          </>
        ) : (
          playback &&
          frame && (
            <>
              <p className={styles.time}>
                {(frame.tick / 10).toFixed(1)} s / {(playback.totalTicks / 10).toFixed(1)} s
              </p>
              <input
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
              <div className={styles.playbackButtons}>
                <button
                  type="button"
                  onClick={() => {
                    if (frame.finished) setTick(0)
                    setPlaying((p) => !p)
                  }}
                >
                  {playing ? 'Pause' : frame.finished ? 'Rejouer' : 'Lecture'}
                </button>
                {SPEEDS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={s === speed}
                    className={s === speed ? styles.speedActive : undefined}
                    onClick={() => setSpeed(s)}
                  >
                    ×{s}
                  </button>
                ))}
              </div>
              {frame.finished && result && (
                <p className={styles.outcome}>
                  {result.winner === 'draw'
                    ? 'Égalité'
                    : result.winner === 'A'
                      ? 'Victoire !'
                      : 'Défaite'}
                  {result.reason === 'timeout' ? ' (temps écoulé)' : ''}
                </p>
              )}
              <ol className={styles.log}>
                {frame.log.map((event, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: journal en lecture seule, recalculé à chaque image
                  <li key={i}>{describeEvent(event, nameOf)}</li>
                ))}
              </ol>
              <button type="button" onClick={backToEdit}>
                Modifier les royaumes
              </button>
            </>
          )
        )}
        {message && (
          <p className={styles.message} role="alert">
            {message}
          </p>
        )}
      </aside>
    </div>
  )
}

function KingdomHeader({ side, snapshot }: { side: Side; snapshot?: KingdomSnapshot }) {
  return (
    <header className={styles.kingdomHeader}>
      <h2>{SIDE_LABELS[side]}</h2>
      {snapshot && (
        <div className={styles.stats}>
          <div className={styles.hpBar}>
            <meter
              className={styles.srOnly}
              aria-label="Points de vie"
              min={0}
              max={snapshot.maxHp}
              value={snapshot.hp}
            />
            <div
              className={styles.hpFill}
              style={{ width: `${(100 * snapshot.hp) / Math.max(1, snapshot.maxHp)}%` }}
            />
            <span>
              {Math.ceil(snapshot.hp)} / {snapshot.maxHp} PV
              {snapshot.armor > 0 ? ` · ${snapshot.armor} Armure` : ''}
            </span>
          </div>
          <ul className={styles.resources}>
            {RESOURCES.map((r) => (
              <li key={r}>
                {RESOURCE_LABELS[r]} {snapshot.resources[r].toFixed(1)}
              </li>
            ))}
            {STATUSES.filter((s) => snapshot.statuses[s] > 0).map((s) => (
              <li key={s} className={styles.status}>
                {STATUS_LABELS[s]} {snapshot.statuses[s]}
              </li>
            ))}
          </ul>
        </div>
      )}
    </header>
  )
}

interface BoardViewProps {
  placements: readonly Placement[]
  selected?: string
  rotation: Rotation
  flashes?: Map<string, BuildingFlash>
  onPlace: (cell: Cell) => void
  onRemove: (uid: string) => void
}

function BoardView({ placements, selected, rotation, flashes, onPlace, onRemove }: BoardViewProps) {
  const [hover, setHover] = useState<Cell>()
  const cells = useMemo(() => occupancy(placements), [placements])
  const byUid = useMemo(() => new Map(placements.map((p) => [p.uid, p])), [placements])

  const previewCells = useMemo(() => {
    if (!selected || !hover) return undefined
    const footprint = preview(selected, hover, rotation)
    const valid = place(placements, {
      uid: '__preview__',
      buildingId: selected,
      origin: hover,
      rotation,
    }).ok
    return { indexes: new Set(footprint.map(cellIndex)), valid }
  }, [selected, hover, rotation, placements])

  const grid: Cell[] = []
  for (let y = 0; y < BOARD_HEIGHT; y++) for (let x = 0; x < BOARD_WIDTH; x++) grid.push({ x, y })

  return (
    <div
      className={styles.board}
      style={{ gridTemplateColumns: `repeat(${BOARD_WIDTH}, 1fr)` }}
      onPointerLeave={() => setHover(undefined)}
    >
      {grid.map((cell) => {
        const index = cellIndex(cell)
        const uid = cells.get(index)
        const placement = uid ? byUid.get(uid) : undefined
        const building = placement ? buildingById(placement.buildingId) : undefined
        const isOrigin = placement && placement.origin.x === cell.x && placement.origin.y === cell.y
        const flash = uid ? flashes?.get(uid) : undefined
        const inPreview = previewCells?.indexes.has(index)
        const className = [
          styles.cell,
          inPreview ? (previewCells?.valid ? styles.previewOk : styles.previewBad) : '',
          flash ? styles[`flash_${flash}`] : '',
        ].join(' ')

        return (
          <button
            key={index}
            type="button"
            className={className}
            style={building ? { background: TRIGGER_COLORS[building.trigger] } : undefined}
            title={building ? `${building.name} (clic pour retirer)` : undefined}
            aria-label={
              building
                ? `${building.name}, case ${cell.x + 1}-${cell.y + 1}`
                : `Case vide ${cell.x + 1}-${cell.y + 1}`
            }
            onPointerEnter={() => setHover(cell)}
            onClick={() => {
              if (uid) {
                if (selected) onRemove(uid)
              } else if (selected) {
                onPlace(cell)
              }
            }}
          >
            {isOrigin && building ? (
              <span className={styles.cellLabel}>{building.name}</span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

function BuildingCard({ building }: { building: Building }) {
  const damage =
    building.damageMin !== null && building.damageMax !== null
      ? `${building.damageMin}–${building.damageMax}`
      : undefined
  return (
    <div className={styles.card}>
      <h3>{building.name}</h3>
      <p className={styles.meta}>
        {FACTION_LABELS[building.faction]} · {TRIGGER_LABELS[building.trigger]} · {building.rarity}{' '}
        · {building.shape}
      </p>
      {building.effectText && <p>{building.effectText}</p>}
      <dl>
        {building.cooldown !== null && (
          <>
            <dt>Cooldown</dt>
            <dd>{building.cooldown} s</dd>
          </>
        )}
        {damage && (
          <>
            <dt>Dégâts</dt>
            <dd>{damage}</dd>
          </>
        )}
        {building.costs.length > 0 && (
          <>
            <dt>Coût</dt>
            <dd>
              {building.costs.map((c) => `${c.amount} ${RESOURCE_LABELS[c.resource]}`).join(' + ')}
            </dd>
          </>
        )}
        {building.production.length > 0 && (
          <>
            <dt>Production</dt>
            <dd>
              {building.production
                .map((p) => `${p.perSecond}/s ${RESOURCE_LABELS[p.resource]}`)
                .join(', ')}
            </dd>
          </>
        )}
      </dl>
    </div>
  )
}
