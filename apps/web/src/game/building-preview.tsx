import type { Building, Plot } from '@kingsplot/data'
import { DEFAULT_RULES } from '@kingsplot/engine'
import type { CSSProperties, ReactNode } from 'react'
import { formatNumber, type Messages, useContent, useLocale, useT } from '@/i18n'
import { Icon, SpriteSymbol } from '@/ui/icon'
import { BuildingModel } from './building-model'
import styles from './building-preview.module.css'
import { ShapeLoad } from './caravan'
import { plotColor } from './catalog'

/*
 * Fiche d'une pièce (DESIGN.md §4.1) : vitrine du modèle, nom, rareté, faction, forme, prix ;
 * puis les chiffres en pastilles, les ressources et l'effet. Les sections sans donnée ne sont
 * pas affichées. En boutique elle s'ouvre au survol, près de la pièce survolée.
 * Pas encore : DPS (formule de la Légende non compilée), bonus de position, section combat.
 */

const pctOf = (t: Messages, n: number) => t.preview.percent(Math.round(n * 100))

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
  const t = useT()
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
              {level && level > 1 && <span className={styles.level}>{t.kingdom.level(level)}</span>}
            </p>
          )}
        </div>
        <span className={styles.price} title={t.preview.price}>
          <SpriteSymbol id="c-seal" width={22} label={t.labels.seals} />
          {price}
        </span>
      </header>
      {children && <div className={styles.body}>{children}</div>}
      {hint && <footer className={styles.hint}>{hint}</footer>}
    </article>
  )
}

/** Tuile de stat (DESIGN.md §4.1, point 2) : pastille d'icône, valeur, libellé, empilés. */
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
    <span className={styles.stat} style={{ '--stat': color } as CSSProperties}>
      <span className={styles.statIcon}>
        <Icon name={icon} size={15} />
      </span>
      <strong>{value}</strong>
      <small>{label}</small>
    </span>
  )
}

/** Précision et critique (point 3) : une ligne de pastilles sous les tuiles. */
function Rate({
  icon,
  label,
  value,
  title,
}: {
  icon: string
  label: string
  value: number
  title: string
}) {
  const t = useT()
  return (
    <span className={styles.rate} title={title}>
      <Icon name={icon} size={14} />
      {label} <b>{pctOf(t, value)}</b>
    </span>
  )
}

function ResourceLine({
  resource,
  amount,
  children,
}: {
  resource: Building['costs'][number]['resource']
  amount: string
  children: ReactNode
}) {
  const t = useT()
  return (
    <p className={styles.resource}>
      <span
        className={styles.token}
        style={{ background: `var(--kp-color-resource-${resource})` }}
        role="img"
        aria-label={t.labels.resources[resource]}
      >
        <Icon name={resource} size={13} />
      </span>
      <strong className={styles.amount}>{amount}</strong>
      <span>{children}</span>
    </p>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h4 className={styles.sectionTitle}>{title}</h4>
      {children}
    </section>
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
  const t = useT()
  const p_ = t.preview
  const content = useContent()
  const locale = useLocale()
  const fmt = (n: number) => formatNumber(n, locale)
  const pct = (n: number) => pctOf(t, n)
  const damage =
    b.damageMin !== null && b.damageMax !== null ? `${b.damageMin}–${b.damageMax}` : undefined
  const tiles = [
    damage && (
      <Stat
        key="d"
        icon="sword"
        color="var(--kp-color-stat-damage)"
        value={damage}
        label={p_.damage}
      />
    ),
    b.cooldown !== null && (
      <Stat
        key="c"
        icon="clock"
        color="var(--kp-color-stat-cooldown)"
        value={`${fmt(b.cooldown)} s`}
        label={p_.cooldown}
      />
    ),
    b.heal !== null && (
      <Stat
        key="h"
        icon="heal"
        color="var(--kp-color-stat-heal)"
        value={`+${fmt(b.heal)}`}
        label={p_.heal}
      />
    ),
    b.armor !== null && (
      <Stat
        key="r"
        icon="shield"
        color="var(--kp-color-stat-armor)"
        value={`+${fmt(b.armor)}`}
        label={t.labels.armor}
      />
    ),
    b.maxHp !== null && (
      <Stat
        key="p"
        icon="heart"
        color="var(--kp-color-stat-damage)"
        value={`+${fmt(b.maxHp)}`}
        label={p_.maxHp}
      />
    ),
  ].filter(Boolean)
  const perSecond = (amount: number) =>
    b.cooldown ? ` · ${fmt(Math.round((amount / b.cooldown) * 100) / 100)}/s` : ''

  return (
    <Card
      rarity={b.rarity}
      label={p_.card(content.name(b.id))}
      showcase={
        <BuildingModel
          building={b}
          fallback={<ShapeLoad shape={b.shape} color={`var(--kp-color-faction-${b.faction})`} />}
        />
      }
      title={content.name(b.id)}
      subtitle={`${t.labels.rarities[b.rarity]} · ${t.labels.factions[b.faction]} · ${b.shape.replace('x', '×')}`}
      chip={
        <span
          className={styles.trigger}
          style={{ background: `var(--kp-color-trigger-${kebab(b.trigger)})` }}
        >
          {t.labels.triggers[b.trigger]}
        </span>
      }
      price={b.price}
      level={level}
      hint={hint}
    >
      {tiles.length > 0 && <div className={styles.stats}>{tiles}</div>}

      {(b.accuracy !== null || (b.critChance ?? 0) > 0) && (
        <div className={styles.rates}>
          {b.accuracy !== null && (
            <Rate
              icon="aim"
              label={p_.accuracy}
              value={b.accuracy}
              title={p_.accuracyHint(
                pct(DEFAULT_RULES.vigilanceAccuracy),
                pct(DEFAULT_RULES.smokeAccuracy),
              )}
            />
          )}
          {(b.critChance ?? 0) > 0 && (
            <Rate
              icon="crit"
              label={p_.crit}
              value={b.critChance ?? 0}
              title={p_.critHint(fmt(DEFAULT_RULES.critMultiplier))}
            />
          )}
        </div>
      )}

      {b.production.length > 0 && (
        <Section title={p_.production}>
          {b.production.map((p) => (
            <ResourceLine key={p.resource} resource={p.resource} amount={fmt(p.perSecond)}>
              {t.labels.resources[p.resource]} <small>{p_.perSecond}</small>
            </ResourceLine>
          ))}
        </Section>
      )}

      {b.costs.length > 0 && (
        <Section title={p_.consumption}>
          {b.costs.map((c) => (
            <ResourceLine key={c.resource} resource={c.resource} amount={String(c.amount)}>
              {t.labels.resources[c.resource]}{' '}
              <small>
                {p_.perHit}
                {perSecond(c.amount)}
              </small>
            </ResourceLine>
          ))}
        </Section>
      )}

      {b.effectText && <p className={styles.effect}>{content.effect(b.id)}</p>}
    </Card>
  )
}

/** Fiche d'une parcelle, même gabarit que celle d'un bâtiment. */
export function PlotPreview({ plot: p }: { plot: Plot }) {
  const t = useT()
  const content = useContent()
  return (
    <Card
      rarity={p.rarity}
      label={t.preview.card(content.name(p.id))}
      showcase={<ShapeLoad shape={p.shape} color={plotColor(p.id)} terrain />}
      title={content.name(p.id)}
      subtitle={`${t.labels.rarities[p.rarity]} · ${t.preview.plot} · ${t.preview.cells(p.cells)}`}
      price={p.price}
    >
      {p.effectText && <p className={styles.effect}>{content.effect(p.id)}</p>}
      <p className={styles.note}>{t.preview.plotNote}</p>
    </Card>
  )
}
