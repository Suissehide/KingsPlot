import type { Building } from '@kingsplot/data'
import type { Cell } from '@kingsplot/engine'
import type { CSSProperties, ReactNode } from 'react'
import { useContent, useT } from '@/i18n'
import styles from './building-block.module.css'
import { useModelSprite } from './building-model'

/*
 * Remplaçant d'un modèle 3D sur le plateau (DESIGN.md §7) : un bloc à l'emprise exacte du
 * bâtiment, teinté de sa faction, nom en surimpression. Les cases d'un même bâtiment se
 * soudent : on ne voit qu'un seul bloc, même pour une forme en L.
 */

const key = (c: Cell) => `${c.x},${c.y}`

export interface BlockCell {
  cell: Cell
  /** Côtés soudés à une autre case du même bâtiment. */
  top: boolean
  right: boolean
  bottom: boolean
  left: boolean
}

export function joinCells(cells: readonly Cell[]): BlockCell[] {
  const set = new Set(cells.map(key))
  return cells.map((c) => ({
    cell: c,
    top: set.has(key({ x: c.x, y: c.y - 1 })),
    right: set.has(key({ x: c.x + 1, y: c.y })),
    bottom: set.has(key({ x: c.x, y: c.y + 1 })),
    left: set.has(key({ x: c.x - 1, y: c.y })),
  }))
}

/** Case du bloc qui porte le nom : la plus haute, puis la plus à gauche. */
function labelIndex(cells: readonly Cell[]): number {
  let best = 0
  cells.forEach((c, i) => {
    const b = cells[best] as Cell
    if (c.y < b.y || (c.y === b.y && c.x < b.x)) best = i
  })
  return best
}

/** Case du bloc qui porte le sceau : la plus basse, puis la plus à droite. */
function sealIndex(cells: readonly Cell[]): number {
  let best = 0
  cells.forEach((c, i) => {
    const b = cells[best] as Cell
    if (c.y > b.y || (c.y === b.y && c.x > b.x)) best = i
  })
  return best
}

export function BuildingBlock({
  building,
  cells,
  level = 1,
  size = 1,
  state,
  className,
  label,
  showName = true,
  rotation = 0,
}: {
  building: Building
  cells: readonly Cell[]
  level?: number
  /** Taille d'un Bosquet (il grandit à chaque manche), affichée à partir de 2. */
  size?: number
  /** Classe d'état (déclenchement, manque, tenu…) appliquée à chaque case. */
  state?: string
  className?: string
  /** Contenu ajouté sur la case du nom (étiquette « Manque de… »). */
  label?: ReactNode
  showName?: boolean
  /** Quart de tour de la pièce : la vignette du modèle tourne avec elle. */
  rotation?: number
}) {
  const sprite = useModelSprite(building, 'board', rotation)
  const t = useT()
  const content = useContent()
  const minX = Math.min(...cells.map((c) => c.x))
  const minY = Math.min(...cells.map((c) => c.y))
  const spanX = Math.max(...cells.map((c) => c.x)) - minX + 1
  const spanY = Math.max(...cells.map((c) => c.y)) - minY + 1
  const joined = joinCells(cells)
  const first = labelIndex(cells)
  const last = sealIndex(cells)
  const factionVars = {
    '--faction': `var(--kp-color-faction-${building.faction})`,
    '--seal': `var(--kp-color-rarity-${building.rarity}-seal)`,
  }
  const foot = (
    <span className={styles.foot}>
      {level > 1 && <span className={styles.level}>{t.game.levelShort(level)}</span>}
      {size > 1 && <span className={styles.level}>{t.game.sizeShort(size)}</span>}
      <span className={styles.seal} />
    </span>
  )
  return (
    <>
      {joined.map((j, i) => (
        <div
          key={key(j.cell)}
          aria-hidden="true"
          className={[
            styles.block,
            sprite ? styles.modelled : '',
            j.top ? styles.jTop : '',
            j.right ? styles.jRight : '',
            j.bottom ? styles.jBottom : '',
            j.left ? styles.jLeft : '',
            state ?? '',
            className ?? '',
          ].join(' ')}
          style={
            { gridColumn: j.cell.x + 1, gridRow: j.cell.y + 1, ...factionVars } as CSSProperties
          }
        >
          {/* Avec modèle, le liseré passe sous la vignette : nom, niveau et sceau vont au calque du dessus */}
          {!sprite && i === first && showName && (
            <span className={styles.name}>{content.name(building.id)}</span>
          )}
          {!sprite && i === first && label}
          {!sprite && i === last && foot}
        </div>
      ))}
      {sprite &&
        joined.map(
          (j, i) =>
            (i === first || i === last) && (
              <div
                key={`o${key(j.cell)}`}
                aria-hidden="true"
                className={[
                  styles.overlay,
                  j.top ? styles.oTop : '',
                  j.right ? styles.oRight : '',
                  j.bottom ? styles.oBottom : '',
                  j.left ? styles.oLeft : '',
                  state ?? '',
                ].join(' ')}
                style={
                  {
                    gridColumn: j.cell.x + 1,
                    gridRow: j.cell.y + 1,
                    ...factionVars,
                  } as CSSProperties
                }
              >
                {i === first && label}
                {i === last && foot}
              </div>
            ),
        )}
      {sprite && (
        // Le modèle dépasse de son emprise vers le haut (vue penchée) : l'image est calée sur le
        // bas de l'emprise, et une rangée plus basse passe devant une rangée plus haute.
        <div
          aria-hidden="true"
          className={[styles.modelSlot, state ?? ''].join(' ')}
          style={{
            gridColumn: `${minX + 1} / span ${spanX}`,
            gridRow: `${minY + 1} / span ${spanY}`,
            zIndex: 3 + minY + spanY,
          }}
        >
          {/* biome-ignore lint/performance/noImgElement: vignette rendue côté client (data URL) */}
          <img src={sprite} alt="" draggable={false} className={styles.model} />
        </div>
      )}
    </>
  )
}
