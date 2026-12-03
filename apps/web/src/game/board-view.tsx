import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  type Cell,
  type Placement,
  type Resource,
  type Rotation,
} from '@kingsplot/engine'
import { type CSSProperties, useMemo, useState } from 'react'
import { cellIndex, occupancy, place, preview } from './board'
import styles from './board-view.module.css'
import { buildingById, RESOURCE_LABELS } from './catalog'
import type { BuildingFlash, Impact } from './playback'

interface BoardViewProps {
  placements: readonly Placement[]
  /** Bâtiment à poser ; absent pendant le combat (plateau en lecture seule). */
  selected?: string
  rotation: Rotation
  flashes?: Map<string, BuildingFlash>
  shortages?: Map<string, Resource[]>
  impacts?: Impact[]
  onPlace: (cell: Cell) => void
  onRemove: (uid: string) => void
  /** Taille de case du design : domaine du joueur ou de l'adversaire (tokens.json, board). */
  size: 'self' | 'opponent'
}

/**
 * Domaine 9×6 en 2D (rendu provisoire avant le plateau Three.js, DESIGN.md §5). Tant que les
 * modèles 3D manquent, un bâtiment est un bloc à son emprise, teinté de sa faction, nom en
 * surimpression (DESIGN.md §7).
 */
export function BoardView({
  placements,
  selected,
  rotation,
  flashes,
  shortages,
  impacts,
  onPlace,
  onRemove,
  size,
}: BoardViewProps) {
  const [hover, setHover] = useState<Cell>()
  const cells = useMemo(() => occupancy(placements), [placements])
  const footprints = useMemo(
    () =>
      placements.map((p) => {
        const building = buildingById(p.buildingId)
        return { placement: p, building, cells: preview(p.buildingId, p.origin, p.rotation) }
      }),
    [placements],
  )

  const previewCells = useMemo(() => {
    if (!selected || !hover) return undefined
    const valid = place(placements, {
      uid: '__preview__',
      buildingId: selected,
      origin: hover,
      rotation,
    }).ok
    return { indexes: new Set(preview(selected, hover, rotation).map(cellIndex)), valid }
  }, [selected, hover, rotation, placements])

  const grid: Cell[] = []
  for (let y = 0; y < BOARD_HEIGHT; y++) for (let x = 0; x < BOARD_WIDTH; x++) grid.push({ x, y })

  const cellVar = size === 'self' ? 'self' : 'opponent'

  return (
    <div
      className={styles.board}
      style={{ '--cell': `var(--cell-${cellVar})` } as CSSProperties}
      onPointerLeave={() => setHover(undefined)}
    >
      {grid.map((cell) => {
        const index = cellIndex(cell)
        const uid = cells.get(index)
        const inPreview = previewCells?.indexes.has(index)
        const name = uid
          ? footprints.find((f) => f.placement.uid === uid)?.building.name
          : undefined
        return (
          <button
            key={index}
            type="button"
            disabled={!selected}
            className={[
              styles.cell,
              inPreview ? (previewCells?.valid ? styles.dropValid : styles.dropInvalid) : '',
            ].join(' ')}
            style={{ gridColumn: cell.x + 1, gridRow: cell.y + 1 }}
            aria-label={
              name
                ? `${name}, case ${cell.x + 1}-${cell.y + 1}, retirer`
                : `Case ${cell.x + 1}-${cell.y + 1}`
            }
            onPointerEnter={() => setHover(cell)}
            onFocus={() => setHover(cell)}
            onClick={() => {
              if (!selected) return
              if (uid) onRemove(uid)
              else onPlace(cell)
            }}
          />
        )
      })}

      {footprints.map(({ placement, building, cells: covered }) => {
        const flash = flashes?.get(placement.uid)
        const missing = shortages?.get(placement.uid)
        const state = missing ? styles.short : flash ? styles[`flash_${flash}`] : ''
        return covered.map((c, i) => (
          <div
            key={`${placement.uid}-${c.x}-${c.y}`}
            aria-hidden="true"
            className={[styles.block, state].join(' ')}
            style={{
              gridColumn: c.x + 1,
              gridRow: c.y + 1,
              background: `var(--kp-color-faction-${building.faction})`,
            }}
          >
            {i === 0 && <span className={styles.name}>{building.name}</span>}
            {i === 0 && missing && (
              <span className={styles.shortLabel}>
                Manque de {missing.map((r) => RESOURCE_LABELS[r]).join(' et ')}
              </span>
            )}
          </div>
        ))
      })}

      {impacts?.map((impact) => (
        <span
          key={impact.key}
          aria-hidden="true"
          className={impact.crit ? styles.impactCrit : styles.impact}
          style={
            {
              left: `${20 + (hash(impact.key) % 60)}%`,
              top: `${25 + (hash(`${impact.key}y`) % 40)}%`,
              '--age': impact.age / 8,
            } as CSSProperties
          }
        >
          −{impact.amount}
        </span>
      ))}
    </div>
  )
}

/** Position stable d'un chiffre de dégâts (pas d'aléatoire : le rendu reste reproductible). */
function hash(text: string): number {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0
  return h
}
