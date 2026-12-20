import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  type Cell,
  type Placement,
  type Resource,
  type Rotation,
} from '@kingsplot/engine'
import { type CSSProperties, useMemo, useState } from 'react'
import { useContent, useT } from '@/i18n'
import { cx } from '@/ui/kit'
import { cellIndex, occupancy, place, preview } from './board'
import styles from './board-view.module.css'
import { BuildingBlock } from './building-block'
import { buildingById } from './catalog'
import { type BuildingFlash, type Cooldown, IMPACT_TICKS, type Impact } from './playback'
import terrain from './terrain.module.css'

interface BoardViewProps {
  placements: readonly Placement[]
  /** Bâtiment à poser ; absent pendant le combat (plateau en lecture seule). */
  selected?: string
  rotation: Rotation
  flashes?: Map<string, BuildingFlash>
  shortages?: Map<string, Resource[]>
  impacts?: Impact[]
  /** Recharge des bâtiments Actifs (combat) : anneau au-dessus de chacun. */
  cooldowns?: Map<string, Cooldown>
  onPlace: (cell: Cell) => void
  onRemove: (uid: string) => void
  /** Taille de case du design : domaine du joueur ou de l'adversaire (tokens.json, board). */
  size: 'self' | 'opponent'
  /** Sol de chaque case (« x,y ») : parcelles du joueur. Sans lui, place de village partout. */
  ground?: ReadonlyMap<string, { terrain: string; color: string }>
}

const defaultGround = { terrain: 'village-square', color: 'var(--kp-color-terrain-village-square)' }
const openGround = { terrain: 'open', color: undefined }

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
  cooldowns,
  onPlace,
  onRemove,
  size,
  ground: ground_,
}: BoardViewProps) {
  const [hover, setHover] = useState<Cell>()
  const t = useT()
  const content = useContent()
  const cells = useMemo(() => occupancy(placements), [placements])
  const footprints = useMemo(
    () =>
      placements.map((p) => {
        const building = buildingById(p.buildingId)
        return { placement: p, building, cells: preview(p.buildingId, p.origin, p.rotation) }
      }),
    [placements],
  )

  /** Chiffres au-dessus d'un bâtiment : les siens, plus les dégâts qui tombent sur lui. */
  const popupsOver = (uid: string) =>
    (impacts ?? []).filter((impact) => {
      if (impact.uid) return impact.uid === uid
      const n = footprints.length
      return n > 0 && footprints[hash(impact.key) % n]?.placement.uid === uid
    })

  /** Coup frais reçu par un bâtiment : il encaisse (recul, teinte rouge). */
  const struckBy = (uid: string) => {
    if (!impacts?.length) return undefined
    let crit: boolean | undefined
    for (const impact of popupsOver(uid)) {
      if ((impact.kind === 'damage' || impact.kind === 'burn') && impact.age < 2.5) {
        crit = crit || impact.crit
      }
    }
    return crit === undefined ? undefined : { crit }
  }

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
      className={cx(
        terrain.frame,
        styles.board,
        size === 'opponent' ? styles.opponentBoard : styles.selfBoard,
      )}
      style={{ '--cell': `var(--cell-${cellVar})` } as CSSProperties}
      onPointerLeave={() => setHover(undefined)}
    >
      <div className={cx(terrain.grid, selected && terrain.dragging)}>
        {grid.map((cell) => {
          const index = cellIndex(cell)
          const uid = cells.get(index)
          const inPreview = previewCells?.indexes.has(index)
          const id = uid ? footprints.find((f) => f.placement.uid === uid)?.building.id : undefined
          const name = id ? content.name(id) : undefined
          const ground = ground_
            ? (ground_.get(`${cell.x},${cell.y}`) ?? openGround)
            : defaultGround
          return (
            <button
              key={index}
              type="button"
              disabled={!selected}
              className={cx(
                terrain.cell,
                terrain[`t_${ground.terrain}`],
                styles.cell,
                inPreview && (previewCells?.valid ? styles.dropValid : styles.dropInvalid),
              )}
              style={{
                gridColumn: cell.x + 1,
                gridRow: cell.y + 1,
                backgroundColor: ground.color,
              }}
              aria-label={
                name
                  ? t.game.cellWithBuilding(name, cell.x + 1, cell.y + 1)
                  : t.game.cell(cell.x + 1, cell.y + 1)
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
          const struck = struckBy(placement.uid)
          const state = cx(
            missing ? styles.short : flash ? styles[`flash_${flash}`] : undefined,
            struck && (struck.crit ? styles.struckCrit : styles.struck),
          )
          return (
            <BuildingBlock
              key={placement.uid}
              building={building}
              cells={covered}
              rotation={placement.rotation}
              state={state}
              label={
                missing && (
                  <span className={styles.shortLabel}>
                    {t.game.missing(missing.map((r) => t.labels.resources[r]).join(t.labels.and))}
                  </span>
                )
              }
            />
          )
        })}

        {(cooldowns || impacts) &&
          footprints.map(({ placement, cells: covered }) => {
            const cooldown = cooldowns?.get(placement.uid)
            const popups = popupsOver(placement.uid)
            if (!cooldown && popups.length === 0) return null
            const xs = covered.map((c) => c.x)
            const ys = covered.map((c) => c.y)
            const minX = Math.min(...xs)
            const minY = Math.min(...ys)
            return (
              <div
                key={`fx-${placement.uid}`}
                aria-hidden="true"
                className={styles.fx}
                style={{
                  gridColumn: `${minX + 1} / span ${Math.max(...xs) - minX + 1}`,
                  gridRow: `${minY + 1} / span ${Math.max(...ys) - minY + 1}`,
                }}
              >
                {cooldown && (
                  <span
                    className={cx(
                      styles.ring,
                      cooldown.progress > 0.8 && styles.ringHot,
                      cooldown.firedAge !== undefined && cooldown.firedAge < 3 && styles.ringFired,
                    )}
                    style={{ '--p': cooldown.progress } as CSSProperties}
                  />
                )}
                {popups.map((impact) => (
                  <Popup key={impact.key} impact={impact} missLabel={t.combat.miss} />
                ))}
              </div>
            )
          })}

        {/* Domaine vide : les dégâts tombent sur le sol */}
        {footprints.length === 0 &&
          impacts?.map((impact) => (
            <span
              key={impact.key}
              aria-hidden="true"
              className={styles.groundFx}
              style={{
                left: `${20 + (hash(impact.key) % 60)}%`,
                top: `${25 + (hash(`${impact.key}y`) % 40)}%`,
              }}
            >
              <Popup impact={impact} missLabel={t.combat.miss} />
            </span>
          ))}
      </div>
    </div>
  )
}

/** Chiffre flottant : monte et s'efface ; un nuage d'impact sous les dégâts (maquette combat). */
function Popup({ impact, missLabel }: { impact: Impact; missLabel: string }) {
  const life = impact.age / IMPACT_TICKS
  const hurt = impact.kind === 'damage' || impact.kind === 'burn'
  return (
    <span
      className={cx(styles.popup, styles[`popup_${impact.kind}`], impact.crit && styles.popupCrit)}
      style={{ '--life': life } as CSSProperties}
    >
      {hurt && <span className={styles.puff} />}
      {hurt && <Sparks impact={impact} life={life} />}
      <span className={styles.popupText}>
        {impact.kind === 'miss'
          ? missLabel
          : `${hurt ? '−' : '+'}${impact.amount}${impact.crit ? '!' : ''}`}
      </span>
    </span>
  )
}

/**
 * Éclats qui jaillissent du point d'impact : copeaux et étincelles (dorés sur un critique, bleus
 * pour la magie, braises pour la brûlure). Angles tirés du hash de l'impact, pas d'aléatoire.
 */
function Sparks({ impact, life }: { impact: Impact; life: number }) {
  if (life > 0.4) return null
  const count = impact.crit ? 10 : 6
  const reach = impact.crit ? 62 : 40
  const t = life / 0.4
  const ease = 1 - (1 - t) * (1 - t)
  const seed = hash(impact.key)
  return (
    <span
      className={cx(
        styles.sparks,
        impact.crit && styles.sparksCrit,
        impact.magic && styles.sparksMagic,
        impact.kind === 'burn' && styles.sparksBurn,
      )}
    >
      {Array.from({ length: count }, (_, i) => {
        const angle = ((seed >>> (i % 16)) % 360) * 0.0174533 + (i * 2 * Math.PI) / count
        const dist = reach * (0.6 + ((seed >>> (i + 3)) % 40) / 100) * ease
        // Les éclats retombent un peu (gravité), les braises montent
        const fall = impact.kind === 'burn' ? -18 * t : 14 * t * t
        const x = Math.cos(angle) * dist
        const y = Math.sin(angle) * dist * 0.75 + fall
        return (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: éclats fixes d'un même impact
            key={i}
            className={styles.spark}
            style={
              {
                transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${angle.toFixed(2)}rad)`,
                opacity: 1 - t,
              } as CSSProperties
            }
          />
        )
      })}
    </span>
  )
}

/** Position stable d'un chiffre de dégâts (pas d'aléatoire : le rendu reste reproductible). */
function hash(text: string): number {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0
  return h
}
