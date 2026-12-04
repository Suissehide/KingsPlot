import type { Building, Plot } from '@kingsplot/data'
import { type Rotation, shapeCells } from '@kingsplot/engine'
import type { CSSProperties, ReactNode } from 'react'
import { Icon, SpriteSymbol } from '@/ui/icon'
import { cx } from '@/ui/kit'
import styles from './caravan.module.css'
import { plotColor, RESOURCE_LABELS } from './catalog'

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
}: {
  shape: Building['shape'] | Plot['shape']
  color: string
  terrain?: boolean
  rotation?: Rotation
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

/** Plateau, roues et drap du chariot (couleur du drap = rareté). */
function WagonArt({ rarity, empty }: { rarity: string; empty?: boolean }) {
  const spokes = (cx: number) =>
    [0, 45, 90, 135].map((a) => {
      const r = (a * Math.PI) / 180
      const dx = Math.cos(r) * 13
      const dy = Math.sin(r) * 13
      return (
        <path
          key={a}
          d={`M${cx - dx} ${44 - dy}L${cx + dx} ${44 + dy}`}
          stroke="#3E2C1C"
          strokeWidth="1.2"
        />
      )
    })
  return (
    <svg aria-hidden="true" className={styles.art} viewBox="0 0 160 64">
      <ellipse cx="80" cy="58" rx="72" ry="6" fill="rgba(40,30,10,.3)" />
      <path
        d="M20 6H140L152 24H8z"
        fill="#C99A62"
        stroke="#3E2C1C"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M42 7L34 23M70 7L66 23M98 7L102 23M124 7L132 23" stroke="rgba(60,30,10,.3)" />
      <rect x="8" y="24" width="144" height="13" rx="2" fill="#8A5A36" stroke="#3E2C1C" />
      {!empty && (
        <path
          d="M42 24l4 18 8-6 8 6 8-6 8 6 8-6 8 6 8-6 8 6 4-18z"
          fill={`var(--kp-color-rarity-${rarity}-cloth)`}
          stroke="#3E2C1C"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
      )}
      {[34, 126].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="44" r="17" fill="#B98450" stroke="#3E2C1C" strokeWidth="1.6" />
          <circle cx={cx} cy="44" r="12" fill="#7A4E2A" stroke="#3E2C1C" />
          {spokes(cx)}
          <circle cx={cx} cy="44" r="4" fill="#E0A63A" stroke="#3E2C1C" />
        </g>
      ))}
    </svg>
  )
}

/** Pastille de consommation : « 2 [Nourriture] + 1 [Pierre] / 3 s ». */
function Consumption({ building }: { building: Building }) {
  if (building.costs.length === 0 && building.production.length === 0) return null
  const fmt = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
  const produces = building.costs.length === 0
  const items = produces
    ? building.production.map((p) => ({ resource: p.resource, amount: fmt(p.perSecond) }))
    : building.costs.map((c) => ({ resource: c.resource, amount: String(c.amount) }))
  return (
    <span className={cx(styles.pill, produces && styles.pillProduce)}>
      {produces && <span className={styles.pillSign}>+</span>}
      {items.map((it) => (
        <span key={it.resource} className={styles.pillItem}>
          {it.amount}
          <span
            role="img"
            aria-label={RESOURCE_LABELS[it.resource]}
            className={styles.token}
            style={{ background: `var(--kp-color-resource-${it.resource})` }}
          >
            <Icon name={it.resource} size={11} />
          </span>
        </span>
      ))}
      <span className={styles.pillPer}>
        {produces ? '/ s' : building.cooldown ? `/ ${fmt(building.cooldown)} s` : ''}
      </span>
    </span>
  )
}

export interface WagonProps {
  index: number
  building?: Building
  plot?: Plot
  price: number
  sold: boolean
  pinned: boolean
  held: boolean
  pinLabel: string
  pinTitle: string
  onActivate: (e: React.MouseEvent) => void
  onHover: () => void
  onPin: () => void
}

/** Un chariot de la caravane : chargement, drap de rareté, prix, nom, consommation, épingle. */
export function Wagon({
  index,
  building,
  plot,
  price,
  sold,
  pinned,
  held,
  pinLabel,
  pinTitle,
  onActivate,
  onHover,
  onPin,
}: WagonProps) {
  const def = (building ?? plot) as Building | Plot
  const rarity = def.rarity
  const basePrice = def.price
  const onSale = !sold && price < basePrice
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
        } as CSSProperties
      }
    >
      <button
        type="button"
        className={styles.cart}
        data-target={`offer:${index}`}
        disabled={sold}
        onClick={onActivate}
        onPointerEnter={() => !sold && onHover()}
        onFocus={() => !sold && onHover()}
        aria-label={`${def.name}, ${price} Sceaux${sold ? ', vendu' : ''}`}
      >
        <span className={styles.loadSlot}>
          {!sold &&
            (building ? (
              <ShapeLoad
                shape={building.shape}
                color={`var(--kp-color-faction-${building.faction})`}
              />
            ) : plot ? (
              <ShapeLoad shape={plot.shape} color={plotColor(plot.id)} terrain />
            ) : null)}
        </span>
        <WagonArt rarity={rarity} empty={sold} />
        {pinned && !sold && <span className={styles.pinRibbon}>Épinglé</span>}
        {onSale && <span className={styles.sale}>Solde</span>}
      </button>

      {sold ? (
        <span className={styles.soldTag}>Vendu</span>
      ) : (
        <>
          <span className={styles.price}>
            <SpriteSymbol id="c-seal" width={18} label="Sceaux" />
            {onSale && <s className={styles.oldPrice}>{basePrice}</s>}
            <span className={styles.priceValue}>{price}</span>
          </span>
          <span className={styles.name}>{def.name}</span>
          {building ? (
            <Consumption building={building} />
          ) : (
            <span className={cx(styles.pill, styles.pillProduce)}>
              <Icon name="plot" size={13} /> Parcelle {plot?.shape}
            </span>
          )}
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
    <div className={cx(styles.merchant, active && styles.merchantActive)} data-target="merchant">
      <svg aria-hidden="true" className={styles.merchantArt} viewBox="0 0 170 120">
        <ellipse cx="85" cy="112" rx="76" ry="7" fill="rgba(40,30,10,.3)" />
        <path
          d="M18 76V44C18 14 50 4 85 4s67 10 67 40v32z"
          fill="#F1E2B8"
          stroke="#3E2C1C"
          strokeWidth="2"
        />
        <path d="M40 76V30c0-16 20-22 45-22" fill="none" stroke="#B83A2B" strokeWidth="9" />
        <path d="M130 76V30c0-16-20-22-45-22" fill="none" stroke="#B83A2B" strokeWidth="9" />
        <path
          d="M60 76V44a25 25 0 0 1 50 0v32z"
          fill="#4A3A24"
          stroke="#3E2C1C"
          strokeWidth="1.5"
        />
        <circle cx="85" cy="50" r="11" fill="#C2402E" stroke="#3E2C1C" strokeWidth="1.5" />
        <path d="M81 47h8M85 47v8" stroke="#FFD0B8" strokeWidth="2" strokeLinecap="round" />
        <rect x="10" y="76" width="150" height="12" rx="2" fill="#8A5A36" stroke="#3E2C1C" />
        {[42, 128].map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy="96" r="15" fill="#B98450" stroke="#3E2C1C" strokeWidth="1.6" />
            <circle cx={cx} cy="96" r="10" fill="#7A4E2A" stroke="#3E2C1C" />
            <circle cx={cx} cy="96" r="3.5" fill="#E0A63A" stroke="#3E2C1C" />
          </g>
        ))}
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
