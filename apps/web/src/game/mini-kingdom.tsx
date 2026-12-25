import { BOARD_HEIGHT, BOARD_WIDTH, footprint, type RunState } from '@kingsplot/engine'
import type { CSSProperties } from 'react'
import { useT } from '@/i18n'
import { cx } from '@/ui/kit'
import { BuildingBlock } from './building-block'
import { buildingById, plotColor, plotDef, plotTerrain } from './catalog'
import styles from './mini-kingdom.module.css'
import terrain from './terrain.module.css'

const CELLS = Array.from({ length: BOARD_WIDTH * BOARD_HEIGHT }, (_, i) => ({
  x: i % BOARD_WIDTH,
  y: Math.floor(i / BOARD_WIDTH),
}))

/** Vue réduite d'un domaine (menu, fin de run) : même sol et mêmes blocs que le plateau de jeu. */
export function MiniKingdom({
  run,
  cell = 22,
  cellSize,
  label,
  className,
}: {
  run: Pick<RunState, 'plots' | 'buildings'>
  cell?: number
  /** Côté d'une case en CSS (ex. une variable qui suit la fenêtre) ; `cell` sinon. */
  cellSize?: string
  label?: string
  className?: string
}) {
  const t = useT()
  const ground = new Map<string, { terrain: string; color: string }>()
  for (const p of run.plots) {
    const g = { terrain: plotTerrain(p.plotId), color: plotColor(p.plotId) }
    for (const c of footprint(plotDef(p.plotId).shape, p.origin, p.rotation)) {
      ground.set(`${c.x},${c.y}`, g)
    }
  }
  return (
    <div
      role="img"
      aria-label={label ?? t.game.kingdom}
      className={cx(terrain.frame, styles.mini, className)}
      style={{ '--cell': cellSize ?? `${cell}px` } as CSSProperties}
    >
      <div className={terrain.grid}>
        {CELLS.map(({ x, y }) => {
          const g = ground.get(`${x},${y}`)
          return (
            <span
              key={`${x}-${y}`}
              className={cx(terrain.cell, terrain[`t_${g ? g.terrain : 'open'}`])}
              style={{ gridColumn: x + 1, gridRow: y + 1, backgroundColor: g?.color }}
            />
          )
        })}
        {run.buildings.map((b) => {
          const def = buildingById(b.buildingId)
          return (
            <BuildingBlock
              key={b.uid}
              building={def}
              cells={footprint(def.shape, b.origin, b.rotation)}
              level={b.level}
              size={b.size}
              rotation={b.rotation}
              showName={cell >= 36}
            />
          )
        })}
      </div>
    </div>
  )
}
