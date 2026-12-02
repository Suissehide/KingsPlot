import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  buildingCells,
  type Cell,
  footprint,
  type RunContext,
  type RunState,
} from '@kingsplot/engine'
import { type CSSProperties, useMemo } from 'react'
import { buildingById, plotColor, plotDef } from './catalog'
import styles from './run-board.module.css'

const CELLS: Cell[] = Array.from({ length: BOARD_WIDTH * BOARD_HEIGHT }, (_, i) => ({
  x: i % BOARD_WIDTH,
  y: Math.floor(i / BOARD_WIDTH),
}))

const k = (c: Cell) => `${c.x},${c.y}`

/** Ce qui occupe chaque case du domaine : parcelle et bâtiment. */
export function boardIndex(run: RunState, ctx: RunContext) {
  const plots = new Map<string, string>()
  const buildings = new Map<string, string>()
  for (const p of run.plots) {
    for (const c of footprint(plotDef(p.plotId).shape, p.origin, p.rotation)) plots.set(k(c), p.uid)
  }
  for (const b of run.buildings) {
    for (const c of buildingCells(ctx, b)) buildings.set(k(c), b.uid)
  }
  return {
    plotAt: (c: Cell) => plots.get(k(c)),
    buildingAt: (c: Cell) => buildings.get(k(c)),
  }
}

export interface BoardPreview {
  cells: Cell[]
  valid: boolean
}

/**
 * Domaine 9×6 de la construction (maquette boutique.html), en 2D en attendant le plateau 3D :
 * terre nue hors parcelle, sol de la parcelle, bâtiments en blocs teintés de leur faction.
 * Chaque case porte `data-target` : l'écran gère la prise et le dépôt (glisser ou clic).
 */
export function RunBoard({
  run,
  ctx,
  preview,
  held,
}: {
  run: RunState
  ctx: RunContext
  preview?: BoardPreview
  /** uid du bâtiment ou de la parcelle en main, affiché en transparence. */
  held?: string
}) {
  const previewKeys = useMemo(() => new Set(preview?.cells.map(k)), [preview])
  const plotColors = useMemo(() => {
    const map = new Map<string, { color: string; uid: string }>()
    for (const p of run.plots) {
      const color = plotColor(p.plotId)
      for (const c of footprint(plotDef(p.plotId).shape, p.origin, p.rotation)) {
        map.set(k(c), { color, uid: p.uid })
      }
    }
    return map
  }, [run.plots])

  return (
    <fieldset className={styles.board} aria-label="Ton domaine">
      {CELLS.map((c) => {
        const plot = plotColors.get(k(c))
        const inPreview = previewKeys.has(k(c))
        return (
          <button
            key={k(c)}
            type="button"
            data-target={`cell:${c.x}:${c.y}`}
            aria-label={`Case ${c.x + 1}-${c.y + 1}${plot ? '' : ', hors parcelle'}`}
            className={[
              styles.cell,
              held && plot?.uid === held ? styles.lifted : '',
              inPreview ? (preview?.valid ? styles.valid : styles.invalid) : '',
            ].join(' ')}
            style={{
              gridColumn: c.x + 1,
              gridRow: c.y + 1,
              background: plot ? plot.color : 'var(--kp-color-terrain-open-cell)',
            }}
          />
        )
      })}
      {run.buildings.map((b) => {
        const def = buildingById(b.buildingId)
        return buildingCells(ctx, b).map((c, i) => (
          <div
            key={`${b.uid}-${k(c)}`}
            aria-hidden="true"
            className={[styles.block, b.uid === held ? styles.lifted : ''].join(' ')}
            style={
              {
                gridColumn: c.x + 1,
                gridRow: c.y + 1,
                background: `var(--kp-color-faction-${def.faction})`,
                '--seal': `var(--kp-color-rarity-${def.rarity}-seal)`,
              } as CSSProperties
            }
          >
            {i === 0 && <span className={styles.name}>{def.name}</span>}
            {i === 0 && b.level > 1 && <span className={styles.level}>Niv. {b.level}</span>}
          </div>
        ))
      })}
    </fieldset>
  )
}
