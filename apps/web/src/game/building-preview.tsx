import type { Building, Plot } from '@kingsplot/data'
import { DEFAULT_RULES, PLOTS, RUN_RULES } from '@kingsplot/engine'
import type { CSSProperties, ReactNode } from 'react'
import { formatNumber, type Messages, useContent, useLocale, useT } from '@/i18n'
import { SealCoin } from '@/ui/components'
import { Icon } from '@/ui/icon'
import { BuildingModel } from './building-model'
import styles from './building-preview.module.css'
import { ShapeLoad } from './caravan'
import { plotColor } from './catalog'
import { type BonusArea, type EffectLine, effectLines } from './effect-lines'
import { RecipeLines, useRecipes } from './recipes'

/*
 * Fiche d'une pièce (DESIGN.md §4.1) : vitrine du modèle, nom, rareté, faction, forme, prix ;
 * puis les chiffres en pastilles, les ressources, l'effet et les bonus de position. Chaque
 * chiffre n'apparaît qu'une fois : l'effet du tableur est débarrassé de ce que montrent déjà
 * les tuiles et l'en-tête (voir `effect-lines.ts`). Les sections sans donnée ne sont pas
 * affichées. En boutique elle s'ouvre au survol, près de la pièce survolée.
 * Pas encore : DPS (formule de la Légende non compilée), bonus actif ou non, section combat.
 */

/** Prix montré dans l'en-tête : achat (chariot, collection) ou revente (pièce possédée). */
export interface PriceTag {
  value: number
  kind: 'buy' | 'sell'
  /** Prix avant solde, barré quand il dépasse `value`. */
  base?: number
}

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
  price?: PriceTag
  level?: number
  children?: ReactNode
  hint?: string
}) {
  const t = useT()
  const priceLabel = price && (price.kind === 'sell' ? t.preview.sellPrice : t.preview.buyPrice)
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
        {price && priceLabel && (
          <span className={styles.price}>
            <SealCoin value={price.value} size={40} label={`${t.labels.seals}, ${priceLabel}`} />
            <small>
              {price.base !== undefined && price.base > price.value && <s>{price.base}</s>}
              {priceLabel}
            </small>
          </span>
        )}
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

/** Glyphe 3×3 d'un bonus : le bâtiment au centre, la zone qu'il regarde allumée. */
const AREA_CELLS: Record<BonusArea, number[]> = {
  adjacent: [1, 3, 5, 7],
  radius: [0, 1, 2, 3, 5, 6, 7, 8],
  row: [3, 5],
  column: [1, 7],
  above: [1],
  grid: [0, 1, 2, 3, 5, 6, 7, 8],
  edge: [0, 3, 6],
  bottomRow: [6, 7, 8],
}

function AreaGlyph({ area, label }: { area: BonusArea; label: string }) {
  const lit = new Set(AREA_CELLS[area])
  return (
    <span className={styles.area} data-area={area} role="img" aria-label={label} title={label}>
      {Array.from({ length: 9 }, (_, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: case fixe de la grille 3×3
          key={i}
          className={i === 4 ? styles.areaSelf : lit.has(i) ? styles.areaLit : undefined}
        />
      ))}
    </span>
  )
}

function Line({ line, children }: { line: EffectLine; children?: ReactNode }) {
  return (
    <li className={styles.line}>
      {children}
      <span>
        {line.when && <b className={styles.when}>{line.when} : </b>}
        {line.text}
      </span>
    </li>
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
  price,
  hint,
}: {
  building: Building
  /** Niveau de l'exemplaire possédé (fusion), affiché à partir de 2. */
  level?: number
  /** Prix affiché ; par défaut le prix d'achat du tableur. */
  price?: PriceTag
  /** Aide affichée au pied de la fiche ; absente par défaut. */
  hint?: string
}) {
  const t = useT()
  const p_ = t.preview
  const recipes = useRecipes(b.id)
  const content = useContent()
  const locale = useLocale()
  const fmt = (n: number) => formatNumber(n, locale)
  const pct = (n: number) => pctOf(t, n)
  const damage =
    b.damageMin !== null && b.damageMax !== null
      ? [...new Set([b.damageMin, b.damageMax])].join('–')
      : undefined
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
  const { effects, bonuses } = effectLines(content.effect(b.id), b, locale)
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
        // « Actif » se lisait comme un état (« déjà posé ») : un bâtiment qui agit à chaque
        // recharge se reconnaît à sa tuile Recharge, seuls les autres déclenchements ont un badge.
        b.trigger !== 'active' && (
          <span
            className={styles.trigger}
            style={{ background: `var(--kp-color-trigger-${kebab(b.trigger)})` }}
          >
            {t.labels.triggers[b.trigger]}
          </span>
        )
      }
      price={price ?? { value: b.price, kind: 'buy' }}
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

      {effects.length > 0 && (
        <Section title={p_.effect}>
          <ul className={styles.lines}>
            {effects.map((line) => (
              <Line key={line.text} line={line} />
            ))}
          </ul>
        </Section>
      )}

      {bonuses.length > 0 && (
        <Section title={p_.bonuses}>
          <ul className={styles.lines}>
            {bonuses.map((line) => (
              <Line key={line.text} line={line}>
                {line.area && <AreaGlyph area={line.area} label={p_.areas[line.area]} />}
              </Line>
            ))}
          </ul>
        </Section>
      )}

      {recipes.length > 0 && (
        <Section title={t.recipes.title}>
          <RecipeLines recipes={recipes} />
        </Section>
      )}
    </Card>
  )
}

/** Parcelles « Aucun bonus » : la Village Square et les parcelles neutres de la caravane. */
const NO_BONUS = new Set(['P00', ...RUN_RULES.neutralPlots])

/** La parcelle agit-elle sur les bâtiments posés dessus (et pas seulement sur le royaume) ? */
const perBuilding = (id: string) =>
  (PLOTS[id]?.combat ?? []).some((e) => e.kind !== 'flat' && e.kind !== 'perEmptyCell') ||
  (PLOTS[id]?.run ?? []).some((e) => e.kind === 'fullResale')

/** Fiche d'une parcelle, même gabarit que celle d'un bâtiment. */
export function PlotPreview({ plot: p, price }: { plot: Plot; price?: PriceTag }) {
  const t = useT()
  const content = useContent()
  return (
    <Card
      rarity={p.rarity}
      label={t.preview.card(content.name(p.id))}
      showcase={<ShapeLoad shape={p.shape} color={plotColor(p.id)} terrain />}
      title={content.name(p.id)}
      subtitle={`${t.labels.rarities[p.rarity]} · ${t.preview.plot} · ${t.preview.cells(p.cells)}`}
      price={price}
    >
      {p.effectText && <p className={styles.effect}>{content.effect(p.id)}</p>}
      {perBuilding(p.id) && <p className={styles.note}>{t.preview.plotNote}</p>}
      {!PLOTS[p.id] && !NO_BONUS.has(p.id) && (
        <p className={styles.note}>{t.preview.plotPending}</p>
      )}
    </Card>
  )
}
