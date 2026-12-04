import type { Building, Plot } from '@kingsplot/data'
import type { CSSProperties, ReactNode } from 'react'
import { Icon, SpriteSymbol } from '@/ui/icon'
import { BuildingModel } from './building-model'
import styles from './building-preview.module.css'
import { ShapeLoad } from './caravan'
import {
  FACTION_LABELS,
  plotColor,
  RARITY_LABELS,
  RESOURCE_LABELS,
  TRIGGER_LABELS,
} from './catalog'

/*
 * Fiche d'une pièce (DESIGN.md §4.1) : vitrine du modèle, nom, rareté, faction, forme, prix ;
 * puis les chiffres en pastilles, les ressources et l'effet. Les sections sans donnée ne sont
 * pas affichées. En boutique elle s'ouvre au survol, près de la pièce survolée.
 * Pas encore : DPS (formule de la Légende non compilée), bonus de position, section combat.
 */

const fmt = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })

function kebab(id: string): string {
  return id.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
}

function Card({
  rarity,
  label,
  showcase,
  title,
  subtitle,
  chip,
  price,
  level,
  children,
  hint,
}: {
  rarity: Building['rarity']
  label: string
  showcase: ReactNode
  title: string
  subtitle: string
  chip?: ReactNode
  price: number
  level?: number
  children?: ReactNode
  hint?: string
}) {
  return (
    <article
      className={styles.card}
      aria-label={label}
      style={
        {
          '--frame': `var(--kp-color-rarity-${rarity}-frame)`,
          '--frame-light': `var(--kp-color-rarity-${rarity}-frame-light)`,
          '--seal': `var(--kp-color-rarity-${rarity}-seal)`,
        } as CSSProperties
      }
    >
      <header className={styles.head}>
        <span aria-hidden="true" className={styles.showcase}>
          {showcase}
        </span>
        <div className={styles.titles}>
          <h3>{title}</h3>
          <p className={styles.subtitle}>{subtitle}</p>
          {(chip || (level && level > 1)) && (
            <p className={styles.chips}>
              {chip}
              {level && level > 1 && <span className={styles.level}>Niveau {level}</span>}
            </p>
          )}
        </div>
        <span className={styles.price} title="Prix en Sceaux">
          <SpriteSymbol id="c-seal" width={22} label="Sceaux" />
          {price}
        </span>
      </header>
      {children && <div className={styles.body}>{children}</div>}
      {hint && <footer className={styles.hint}>{hint}</footer>}
    </article>
  )
}

function Stat({
  icon,
  color,
  value,
  label,
}: {
  icon: string
  color: string
  value: string
  label: string
}) {
  return (
    <span className={styles.stat} style={{ '--stat': color } as CSSProperties} title={label}>
      <Icon name={icon} size={15} />
      <strong>{value}</strong>
      <small>{label}</small>
    </span>
  )
}

function ResourceLine({
  resource,
  children,
}: {
  resource: Building['costs'][number]['resource']
  children: ReactNode
}) {
  return (
    <p className={styles.resource}>
      <span
        className={styles.token}
        style={{ background: `var(--kp-color-resource-${resource})` }}
        role="img"
        aria-label={RESOURCE_LABELS[resource]}
      >
        <Icon name={resource} size={13} />
      </span>
      <span>{children}</span>
    </p>
  )
}

export function BuildingPreview({
  building: b,
  level,
  hint,
}: {
  building: Building
  /** Niveau de l'exemplaire possédé (fusion), affiché à partir de 2. */
  level?: number
  /** Aide affichée au pied de la fiche ; absente par défaut. */
  hint?: string
}) {
  const damage =
    b.damageMin !== null && b.damageMax !== null ? `${b.damageMin}–${b.damageMax}` : undefined
  const stats = [
    damage && (
      <Stat
        key="d"
        icon="sword"
        color="var(--kp-color-stat-damage)"
        value={damage}
        label="Dégâts"
      />
    ),
    b.cooldown !== null && (
      <Stat
        key="c"
        icon="clock"
        color="var(--kp-color-stat-cooldown)"
        value={`${fmt(b.cooldown)} s`}
        label="Recharge"
      />
    ),
    b.accuracy !== null && (
      <Stat
        key="a"
        icon="aim"
        color="var(--kp-color-ui-ink-soft)"
        value={`${Math.round(b.accuracy * 100)} %`}
        label="Précision"
      />
    ),
    b.critChance !== null && (
      <Stat
        key="k"
        icon="crit"
        color="var(--kp-color-rarity-legendary-seal)"
        value={`${Math.round(b.critChance * 100)} %`}
        label="Critique"
      />
    ),
  ].filter(Boolean)

  return (
    <Card
      rarity={b.rarity}
      label={`Fiche : ${b.name}`}
      showcase={
        <BuildingModel
          building={b}
          fallback={<ShapeLoad shape={b.shape} color={`var(--kp-color-faction-${b.faction})`} />}
        />
      }
      title={b.name}
      subtitle={`${RARITY_LABELS[b.rarity]} · ${FACTION_LABELS[b.faction]} · ${b.shape.replace('x', '×')}`}
      chip={
        <span
          className={styles.trigger}
          style={{ background: `var(--kp-color-trigger-${kebab(b.trigger)})` }}
        >
          {TRIGGER_LABELS[b.trigger]}
        </span>
      }
      price={b.price}
      level={level}
      hint={hint}
    >
      {stats.length > 0 && <div className={styles.stats}>{stats}</div>}

      {(b.costs.length > 0 || b.production.length > 0) && (
        <div className={styles.resources}>
          {b.production.map((p) => (
            <ResourceLine key={`p-${p.resource}`} resource={p.resource}>
              Produit <strong>{fmt(p.perSecond)}</strong> {RESOURCE_LABELS[p.resource]}
              <small> / s</small>
            </ResourceLine>
          ))}
          {b.costs.map((c) => (
            <ResourceLine key={`c-${c.resource}`} resource={c.resource}>
              Consomme <strong>{c.amount}</strong> {RESOURCE_LABELS[c.resource]}
              <small> par frappe</small>
            </ResourceLine>
          ))}
        </div>
      )}

      {b.effectText && <p className={styles.effect}>{b.effectText}</p>}
    </Card>
  )
}

/** Fiche d'une parcelle, même gabarit que celle d'un bâtiment. */
export function PlotPreview({ plot: p }: { plot: Plot }) {
  return (
    <Card
      rarity={p.rarity}
      label={`Fiche : ${p.name}`}
      showcase={<ShapeLoad shape={p.shape} color={plotColor(p.id)} terrain />}
      title={p.name}
      subtitle={`${RARITY_LABELS[p.rarity]} · Parcelle · ${p.cells} case${p.cells > 1 ? 's' : ''}`}
      price={p.price}
    >
      {p.effectText && <p className={styles.effect}>{p.effectText}</p>}
      <p className={styles.note}>
        Pour l'instant, une parcelle donne de la place à construire ; son effet n'est pas encore
        appliqué en combat.
      </p>
    </Card>
  )
}
