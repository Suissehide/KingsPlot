import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  buildingCells,
  type Cell,
  footprint,
  type RunContext,
  type RunState,
} from '@kingsplot/engine'
import { useMemo } from 'react'
import { useT } from '@/i18n'
import { cx } from '@/ui/kit'
import { BuildingBlock } from './building-block'
import { buildingById, plotColor, plotDef, plotTerrain } from './catalog'
import styles from './run-board.module.css'
import terrain from './terrain.module.css'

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

/** Portée du bâtiment survolé ou en main : cases visées, et celles où un bâtiment profite. */
export interface BoardReach {
  cells: Cell[]
  /** Clés `x,y` des cases dont le bâtiment remplit le filtre de l'effet. */
  hits: ReadonlySet<string>
}

export const cellKey = k

/** Étoile de portée : petite et pâle sur une case vide, dorée sur un bâtiment qui en profite. */
function ReachStar({ c, hit }: { c: Cell; hit: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(styles.star, hit && styles.starHit)}
      style={{ gridColumn: c.x + 1, gridRow: c.y + 1 }}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M12 2.5l2.7 6.1 6.6.6-5 4.4 1.5 6.5L12 16.7l-5.8 3.4 1.5-6.5-5-4.4 6.6-.6z" />
      </svg>
    </span>
  )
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
  reach,
  held,
}: {
  run: RunState
  ctx: RunContext
  preview?: BoardPreview
  reach?: BoardReach
  /** uid du bâtiment ou de la parcelle en main, affiché en transparence. */
  held?: string
}) {
  const t = useT()
  const previewKeys = useMemo(() => new Set(preview?.cells.map(k)), [preview])
  const plotCells = useMemo(() => {
    const map = new Map<string, { color: string; terrain: string; uid: string }>()
    for (const p of run.plots) {
      const color = plotColor(p.plotId)
      const terrain = plotTerrain(p.plotId)
      for (const c of footprint(plotDef(p.plotId).shape, p.origin, p.rotation)) {
        map.set(k(c), { color, terrain, uid: p.uid })
      }
    }
    return map
  }, [run.plots])

  return (
    <div className={cx(terrain.frame, styles.board)}>
      <fieldset
        className={cx(terrain.grid, (held || preview) && terrain.dragging)}
        aria-label={t.game.yourDomain}
      >
        {CELLS.map((c) => {
          const plot = plotCells.get(k(c))
          const inPreview = previewKeys.has(k(c))
          // Joint entre deux sols voisins de parcelles différentes
          const seam = (dx: number, dy: number) => {
            if (!plot) return false
            const next = plotCells.get(k({ x: c.x + dx, y: c.y + dy }))
            return next !== undefined && next.uid !== plot.uid
          }
          return (
            <button
              key={k(c)}
              type="button"
              data-target={`cell:${c.x}:${c.y}`}
              aria-label={t.game.boardCell(c.x + 1, c.y + 1, Boolean(plot))}
              className={cx(
                terrain.cell,
                terrain[`t_${plot ? plot.terrain : 'open'}`],
                styles.cell,
                seam(0, -1) && styles.seamN,
                seam(1, 0) && styles.seamE,
                seam(0, 1) && styles.seamS,
                seam(-1, 0) && styles.seamW,
                held && plot?.uid === held && !inPreview && styles.lifted,
                inPreview && (preview?.valid ? styles.valid : styles.invalid),
              )}
              style={{
                gridColumn: c.x + 1,
                gridRow: c.y + 1,
                backgroundColor: plot ? plot.color : undefined,
              }}
            />
          )
        })}
        {run.buildings.map((b) => (
          <BuildingBlock
            key={b.uid}
            building={buildingById(b.buildingId)}
            cells={buildingCells(ctx, b)}
            level={b.level}
            size={b.size}
            rotation={b.rotation}
            state={b.uid === held ? styles.lifted : undefined}
          />
        ))}
        {reach?.cells.map((c) => (
          <ReachStar key={`reach-${k(c)}`} c={c} hit={reach.hits.has(k(c))} />
        ))}
      </fieldset>
    </div>
  )
}
