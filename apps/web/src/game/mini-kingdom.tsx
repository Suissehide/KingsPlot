import { BOARD_HEIGHT, BOARD_WIDTH, footprint, type RunState } from '@kingsplot/engine'
import type { CSSProperties } from 'react'
import { buildingById, plotColor, plotDef } from './catalog'
import styles from './mini-kingdom.module.css'

const CELLS = Array.from({ length: BOARD_WIDTH * BOARD_HEIGHT }, (_, i) => ({
  x: i % BOARD_WIDTH,
  y: Math.floor(i / BOARD_WIDTH),
}))

/** Vue réduite d'un domaine (menu, fin de run) : parcelles et bâtiments en aplats. */
export function MiniKingdom({
  run,
  cell = 22,
  label = 'Royaume',
}: {
  run: Pick<RunState, 'plots' | 'buildings'>
  cell?: number
  label?: string
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className={styles.mini}
      style={{ '--cell': `${cell}px` } as CSSProperties}
    >
      {CELLS.map(({ x, y }) => (
        <span
          key={`${x}-${y}`}
          className={styles.cell}
          style={{ gridColumn: x + 1, gridRow: y + 1 }}
        />
      ))}
      {run.plots.flatMap((p) =>
        footprint(plotDef(p.plotId).shape, p.origin, p.rotation).map((c) => (
          <span
            key={`${p.uid}-${c.x}-${c.y}`}
            className={styles.plot}
            style={{ gridColumn: c.x + 1, gridRow: c.y + 1, background: plotColor(p.plotId) }}
          />
        )),
      )}
      {run.buildings.flatMap((b) => {
        const def = buildingById(b.buildingId)
        return footprint(def.shape, b.origin, b.rotation).map((c) => (
          <span
            key={`${b.uid}-${c.x}-${c.y}`}
            className={styles.building}
            style={{
              gridColumn: c.x + 1,
              gridRow: c.y + 1,
              background: `var(--kp-color-faction-${def.faction})`,
            }}
          />
        ))
      })}
    </div>
  )
}
