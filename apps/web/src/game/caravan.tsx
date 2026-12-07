import type { Building, Plot } from '@kingsplot/data'
import { type Rotation, shapeCells } from '@kingsplot/engine'
import type { CSSProperties, ReactNode } from 'react'
import { useContent, useT } from '@/i18n'
import { SealCoin } from '@/ui/components'
import { Icon } from '@/ui/icon'
import { cx } from '@/ui/kit'
import { BuildingModel } from './building-model'
import styles from './caravan.module.css'
import { plotColor } from './catalog'

/*
 * La caravane de la boutique (DESIGN.md §5) : chaque offre est un chariot sur la route, le
 * marchand ferme la marche. Le chargement montre l'emprise du bâtiment ou de la parcelle :
 * c'est l'emplacement du futur modèle 3D (vue `wagon`, cadre de 128×104).
 */

/** Emprise d'une pièce en petites cases : la forme se lit avant même de prendre le chariot. */
export function ShapeLoad({
  shape,
  color,
  terrain,
  rotation = 0,
  cell,
}: {
  shape: Building['shape'] | Plot['shape']
  color: string
  terrain?: boolean
  rotation?: Rotation
  /** Côté fixe d'une case (CSS) : la taille ne change plus quand la pièce pivote. */
  cell?: string
}) {
  const cells = shapeCells(shape, rotation)
  const w = Math.max(...cells.map((c) => c.x)) + 1
  const h = Math.max(...cells.map((c) => c.y)) + 1
  return (
    <span
      className={cx(styles.shape, terrain && styles.shapeTerrain)}
      style={
        {
          '--cols': w,
          '--rows': h,
          '--load': color,
          ...(cell ? { '--size': cell } : {}),
        } as CSSProperties
      }
      aria-hidden="true"
    >
      {cells.map((c) => (
        <span
          key={`${c.x}-${c.y}`}
          className={styles.shapeCell}
          style={{ gridColumn: c.x + 1, gridRow: c.y + 1 }}
        />
      ))}
    </span>
  )
}

/**
 * Place qu'une pièce prend sur le domaine : mini-grille à cases fixes (une case du chariot =
 * une case du domaine, quelle que soit la forme) et dimensions en clair. Toujours visible, même
 * quand le modèle 3D remplace le chargement provisoire.
 */
export function Footprint({
  shape,
  color,
}: {
  shape: Building['shape'] | Plot['shape']
  color: string
}) {
  const cells = shapeCells(shape, 0)
  const w = Math.max(...cells.map((c) => c.x)) + 1
  const h = Math.max(...cells.map((c) => c.y)) + 1
  const filled = new Set(cells.map((c) => `${c.x}-${c.y}`))
  const n = cells.length
  const t = useT()
  return (
    <span
      className={styles.footprint}
      title={t.game.footprintTitle(n, w, h)}
      aria-label={t.game.footprintLabel(n, w, h)}
      role="img"
    >
      <span
        className={styles.footGrid}
        style={{ '--cols': w, '--rows': h, '--load': color } as CSSProperties}
        aria-hidden="true"
      >
        {Array.from({ length: w * h }, (_, i) => {
          const x = i % w
          const y = Math.floor(i / w)
          return (
            <span
              key={`${x}-${y}`}
              className={filled.has(`${x}-${y}`) ? styles.footOn : styles.footOff}
            />
          )
        })}
      </span>
      <span aria-hidden="true" className={styles.footLabel}>
        {w}×{h}
      </span>
    </span>
  )
}

/** Bœuf de trait vu de dessus, tourné vers la droite (sens de la marche). */
function Ox({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="2" cy="3" rx="17" ry="10" fill="rgba(40,30,10,.25)" />
      <ellipse cx="0" cy="0" rx="16" ry="9" fill="#9A6A42" stroke="#3E2C1C" strokeWidth="1.4" />
      <path d="M-6 -6c4 3 4 9 0 12" fill="none" stroke="rgba(62,44,28,.35)" strokeWidth="1.5" />
      <ellipse cx="17" cy="0" rx="6.5" ry="5.5" fill="#B07C4C" stroke="#3E2C1C" strokeWidth="1.3" />
      <path
        d="M16 -5c2-3 5-4 7-3M16 5c2 3 5 4 7 3"
        fill="none"
        stroke="#F1E2B8"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M-16 0h-5" stroke="#3E2C1C" strokeWidth="1.5" strokeLinecap="round" />
    </g>
  )
}

/** Roue vue de dessus : un patin sombre qui dépasse du plateau. */
function Wheel({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x} y={y} width="24" height="9" rx="3" fill="#5A3A22" stroke="#3E2C1C" />
      <path
        d={`M${x + 6} ${y + 1}v7M${x + 12} ${y + 1}v7M${x + 18} ${y + 1}v7`}
        stroke="rgba(255,220,170,.25)"
      />
    </g>
  )
}

/**
 * Chariot vu de dessus, attelé vers la droite : plateau de planches, roues aux quatre coins,
 * drap à la couleur de la rareté qui dépasse des ridelles, bœuf de trait devant.
 */
function WagonArt({ rarity, empty }: { rarity: string; empty?: boolean }) {
  const cloth = `var(--kp-color-rarity-${rarity}-cloth)`
  return (
    <svg aria-hidden="true" className={styles.art} viewBox="0 0 200 100">
      <rect x="18" y="22" width="128" height="66" rx="6" fill="rgba(40,30,10,.28)" />
      <Wheel x={22} y={9} />
      <Wheel x={22} y={82} />
      <Wheel x={104} y={9} />
      <Wheel x={104} y={82} />
      <path d="M140 44L164 50L140 56" fill="none" stroke="#6E4426" strokeWidth="3" />
      <path d="M163 38v24" stroke="#6E4426" strokeWidth="3.5" strokeLinecap="round" />
      <Ox x={180} y={50} />
      <rect
        x="12"
        y="16"
        width="130"
        height="68"
        rx="5"
        fill="#8A5A36"
        stroke="#3E2C1C"
        strokeWidth="1.8"
      />
      <rect x="18" y="22" width="118" height="56" rx="2" fill="#C99A62" stroke="#3E2C1C" />
      <path
        d="M34 22v56M50 22v56M66 22v56M82 22v56M98 22v56M114 22v56"
        stroke="rgba(90,55,25,.3)"
        strokeWidth="1.2"
      />
      {!empty && (
        <g>
          <path
            d="M30 14h94v6l-6 5-6-5-6 5-6-5-6 5-6-5-6 5-6-5-6 5-6-5-6 5-6-5-6 5-6-5-6 5-6-5z"
            fill={cloth}
            stroke="#3E2C1C"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path
            d="M30 86h94v-6l-6-5-6 5-6-5-6 5-6-5-6 5-6-5-6 5-6-5-6 5-6-5-6 5-6-5-6 5-6-5-6 5z"
            fill={cloth}
            stroke="#3E2C1C"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <rect x="28" y="24" width="98" height="52" rx="3" fill={cloth} stroke="#3E2C1C" />
          <rect
            x="32"
            y="28"
            width="90"
            height="44"
            rx="2"
            fill="none"
            stroke="rgba(255,255,255,.3)"
            strokeDasharray="4 3"
          />
        </g>
      )}
      <circle cx="16" cy="20" r="3" fill="#E0A63A" stroke="#3E2C1C" />
      <circle cx="16" cy="80" r="3" fill="#E0A63A" stroke="#3E2C1C" />
    </svg>
  )
}

/** Case du chargement provisoire : la même pour toutes les formes, les tailles se comparent. */
const WAGON_CELL = 'calc(var(--wagon-w, 150px) * 0.12)'

export interface WagonProps {
  index: number
  /** Rang dans le convoi en partant de la tête (0 = le plus à droite) : décale l'arrivée. */
  order?: number
  building?: Building
  plot?: Plot
  price: number
  sold: boolean
  pinned: boolean
  /** Le joueur n'a pas assez de Sceaux pour ce chariot. */
  short?: boolean
  held: boolean
  /** Offert par un événement : gratuit, sans épingle. */
  gift?: boolean
  pinLabel: string
  pinTitle: string
  onActivate: (e: React.MouseEvent) => void
  onHover?: () => void
  onPin: () => void
}

/** Un chariot de la caravane : chargement, drap de rareté, prix, nom, épingle. Les chiffres
 * sont dans la fiche au survol. */
export function Wagon({
  index,
  order = 0,
  building,
  plot,
  price,
  sold,
  pinned,
  short,
  held,
  gift,
  pinLabel,
  pinTitle,
  onActivate,
  onHover,
  onPin,
}: WagonProps) {
  const def = (building ?? plot) as Building | Plot
  const rarity = def.rarity
  const basePrice = def.price
  const onSale = !sold && !gift && price < basePrice
  const t = useT()
  const content = useContent()
  const name = content.name(def.id)
  return (
    <div
      className={cx(
        styles.wagon,
        sold && styles.sold,
        held && styles.held,
        pinned && styles.pinned,
      )}
      style={
        {
          '--glow': `var(--kp-color-rarity-${rarity}-frame-light)`,
          '--order': order,
        } as CSSProperties
      }
    >
      <button
        type="button"
        className={styles.cart}
        data-target={`offer:${index}`}
        disabled={sold}
        onClick={onActivate}
        onPointerEnter={() => !sold && onHover?.()}
        onFocus={() => !sold && onHover?.()}
        aria-label={t.game.wagonLabel(name, price, sold, Boolean(short))}
      >
        <span className={styles.loadSlot}>
          {!sold &&
            (building ? (
              <BuildingModel
                building={building}
                fallback={
                  <ShapeLoad
                    shape={building.shape}
                    color={`var(--kp-color-faction-${building.faction})`}
                    cell={WAGON_CELL}
                  />
                }
              />
            ) : plot ? (
              <ShapeLoad shape={plot.shape} color={plotColor(plot.id)} terrain cell={WAGON_CELL} />
            ) : null)}
        </span>
        <WagonArt rarity={rarity} empty={sold} />
        {pinned && !sold && <span className={styles.pinRibbon}>{t.game.pinned}</span>}
        {onSale && <span className={styles.sale}>{t.game.sale}</span>}
        {gift && !sold && <span className={styles.pinRibbon}>{t.event.gift}</span>}
      </button>

      {sold ? (
        <span className={styles.soldTag}>{t.game.sold}</span>
      ) : (
        <>
          <span className={styles.tags}>
            <span className={styles.price}>
              {onSale && <s className={styles.oldPrice}>{basePrice}</s>}
              <SealCoin value={price} size={36} short={short} />
            </span>
            <Footprint
              shape={def.shape}
              color={building ? `var(--kp-color-faction-${building.faction})` : plotColor(def.id)}
            />
          </span>
          <span className={styles.name}>{name}</span>
          {!gift && (
            <button
              type="button"
              className={cx(styles.pin, pinned && styles.pinOn)}
              aria-pressed={pinned}
              aria-label={pinLabel}
              title={pinTitle}
              onClick={onPin}
            >
              <Icon name="pin" size={16} />
            </button>
          )}
        </>
      )}
    </div>
  )
}

/** Le marchand bâché, en tête de caravane : destination de vente (rachat à 50 %). */
export function MerchantWagon({
  active,
  children,
}: {
  /** Une pièce du domaine ou de la réserve est en main : le marchand s'allume. */
  active: boolean
  children: ReactNode
}) {
  return (
    <div
      className={cx(styles.merchant, active && styles.merchantActive)}
      data-target="merchant"
      style={{ '--order': 0 } as CSSProperties}
    >
      <svg aria-hidden="true" className={styles.merchantArt} viewBox="0 0 200 100">
        <rect x="18" y="20" width="128" height="70" rx="10" fill="rgba(40,30,10,.28)" />
        <Wheel x={22} y={7} />
        <Wheel x={22} y={84} />
        <Wheel x={104} y={7} />
        <Wheel x={104} y={84} />
        <path d="M144 44L164 50L144 56" fill="none" stroke="#6E4426" strokeWidth="3" />
        <path d="M163 38v24" stroke="#6E4426" strokeWidth="3.5" strokeLinecap="round" />
        <Ox x={180} y={50} />
        <rect
          x="10"
          y="14"
          width="136"
          height="72"
          rx="14"
          fill="#F1E2B8"
          stroke="#3E2C1C"
          strokeWidth="2"
        />
        <path
          d="M30 14v72M54 14v72M78 14v72M102 14v72M126 14v72"
          stroke="#B83A2B"
          strokeWidth="10"
        />
        <rect
          x="10"
          y="14"
          width="136"
          height="72"
          rx="14"
          fill="none"
          stroke="#3E2C1C"
          strokeWidth="2"
        />
        <path d="M14 50h128" stroke="rgba(62,44,28,.3)" strokeWidth="2" />
        <circle cx="78" cy="50" r="13" fill="#C2402E" stroke="#3E2C1C" strokeWidth="1.6" />
        <path
          d="M71.5 54.5L70.5 45.5L74.5 49L78 43.5L81.5 49L85.5 45.5L84.5 54.5Z"
          fill="#F0B48F"
          stroke="#6E1A0F"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
      </svg>
      <div className={styles.merchantText}>{children}</div>
    </div>
  )
}

/** La route de la caravane, d'un bord à l'autre de l'écran. */
export function Road() {
  return (
    <svg
      aria-hidden="true"
      className={styles.road}
      viewBox="0 0 1600 120"
      preserveAspectRatio="none"
    >
      <path
        d="M-40 66C260 40 560 70 820 58S1340 36 1640 62"
        fill="none"
        stroke="#8A6A3A"
        strokeWidth="96"
        strokeLinecap="round"
      />
      <path
        d="M-40 66C260 40 560 70 820 58S1340 36 1640 62"
        fill="none"
        stroke="#C9A66A"
        strokeWidth="84"
        strokeLinecap="round"
      />
      <path
        d="M-40 50C260 24 560 54 820 42S1340 20 1640 46"
        fill="none"
        stroke="rgba(90,60,20,.28)"
        strokeWidth="3"
        strokeDasharray="26 30"
      />
      <path
        d="M-40 86C260 60 560 90 820 78S1340 56 1640 82"
        fill="none"
        stroke="rgba(90,60,20,.28)"
        strokeWidth="3"
        strokeDasharray="26 30"
      />
    </svg>
  )
}

/** Classe à poser sur le conteneur des chariots pour couper l'animation d'arrivée. */
export const caravanStill = styles.still

/** Classe du conteneur pendant le départ de la caravane : tout le convoi file vers la droite. */
export const caravanLeaving = styles.leaving

/** Durée du départ, retard du dernier chariot compris (ms) : voir `.leaving` dans le CSS. */
export function leaveDuration(wagons: number): number {
  return LEAVE_MS + wagons * LEAVE_STAGGER_MS
}
const LEAVE_MS = 700
const LEAVE_STAGGER_MS = 60
