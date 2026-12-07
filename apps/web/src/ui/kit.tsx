'use client'

import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { formatNumber, useLocale, useT } from '@/i18n'
import { assetSlug } from '@/lib/assets'
import { Icon, SpriteSymbol } from './icon'
import styles from './kit.module.css'
import { RelicArt } from './relic-art'
import { useStandardRouter } from './standard-pass'

/* Composants d'écran de docs/DESIGN.md §4 qui manquaient : onglets, interrupteur, curseur,
   titre en ruban, plaque de récompense, niche de relique, jeton de collection, barre d'écran. */

export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ')
}

/** Barre du haut d'un écran hors jeu : retour, titre, Renommée. */
export function ScreenBar({
  back,
  backLabel,
  title,
  renown,
}: {
  back: string
  backLabel?: string
  title?: ReactNode
  renown?: number
}) {
  const t = useT()
  const go = useStandardRouter()
  return (
    <header className={styles.bar}>
      <Link
        href={back}
        className={styles.back}
        onClick={(e) => {
          // Clic simple : retour sous l'étendard ; Ctrl/Cmd-clic garde le comportement du lien
          if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
          e.preventDefault()
          void go(back, { back: true })
        }}
      >
        <Icon name="back" size={18} className={styles.backIcon} />
        {backLabel ?? t.ui.back}
      </Link>
      {title && <h1 className={styles.barTitle}>{title}</h1>}
      {renown !== undefined && <RenownCounter value={renown} />}
    </header>
  )
}

export function RenownCounter({ value }: { value: number }) {
  const t = useT()
  const locale = useLocale()
  return (
    <span className={styles.renown}>
      <SpriteSymbol id="c-renown" width={34} label={t.ui.renown} />
      <span>{formatNumber(value, locale)}</span>
    </span>
  )
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div role="tablist" aria-label={label} className={styles.tabs}>
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={t.value === value}
          className={t.value === value ? styles.tabOn : styles.tab}
          onClick={() => onChange(t.value)}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className={styles.toggleRow}>
      <span>
        {label}
        {hint && <small className={styles.hint}>{hint}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        aria-checked={checked}
        className={styles.toggle}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  )
}

export function Slider({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (value: number) => void
}) {
  const t = useT()
  return (
    <label className={styles.sliderRow}>
      <span>{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(value * 100)}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className={styles.slider}
      />
      <span className={styles.sliderValue}>{t.preview.percent(Math.round(value * 100))}</span>
    </label>
  )
}

/** Grand titre en ruban (Victoire, Le royaume est tombé…). */
export function RibbonTitle({
  children,
  tone = 'gold',
}: {
  children: ReactNode
  tone?: 'gold' | 'dark'
}) {
  return (
    <h1 className={cx(styles.ribbonTitle, tone === 'dark' && styles.ribbonDark)}>
      <span>{children}</span>
    </h1>
  )
}

export function RewardPlate({
  symbol,
  value,
  detail,
}: {
  symbol: string
  value: ReactNode
  detail?: ReactNode
}) {
  return (
    <div className={styles.rewardPlate}>
      <SpriteSymbol id={symbol} width={30} />
      <div>
        <strong>{value}</strong>
        {detail && <small>{detail}</small>}
      </div>
    </div>
  )
}

const RELIC_ART = new Set([
  'crown-of-thorns',
  'cornerstone',
  'eternal-torch',
  'leather-purse',
  'loaded-die',
  'war-horn',
])

const CATEGORY_ICON: Record<string, string> = {
  combat: 'sword',
  placement: 'plot',
  economy: 'seal',
  tags: 'crown',
  meta: 'book',
}

/** Slug d'un sprite provisoire de relique (apostrophe retirée, ex. `leather-purse`). */
export const relicSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z]+/g, '-')
    .replace(/^-|-$/g, '')

type Rarity = 'common' | 'rare' | 'epic' | 'legendary'

/**
 * Clef de voûte d'une niche : la rareté se lit à sa forme avant même la couleur. Pierre nue
 * (commun), cabochon (rare), gemme taillée (épique), couronne (légendaire).
 */
function Keystone({ rarity }: { rarity: Rarity }) {
  return (
    <svg viewBox="0 0 40 36" className={styles.keystone} aria-hidden="true">
      <path
        d="M6 2h28l-5 30H11z"
        fill="var(--frame)"
        stroke="var(--kp-color-ui-ink)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M10 5h20l-1 3H11z" fill="var(--frame-light)" opacity=".55" />
      {rarity === 'common' && (
        <path
          d="M14 14h12M15 21h10"
          stroke="var(--kp-color-ui-ink)"
          strokeWidth="1.5"
          opacity=".35"
        />
      )}
      {rarity === 'rare' && (
        <>
          <ellipse
            cx="20"
            cy="17"
            rx="7"
            ry="8"
            fill="var(--seal)"
            stroke="var(--kp-color-ui-ink)"
            strokeWidth="1.8"
          />
          <ellipse cx="20" cy="15.5" rx="4.6" ry="5" fill="var(--frame-light)" />
          <ellipse cx="18.2" cy="13.4" rx="1.6" ry="2" fill="#fff" opacity=".85" />
        </>
      )}
      {rarity === 'epic' && (
        <>
          <path
            d="M20 7l9 10-9 11-9-11z"
            fill="var(--seal)"
            stroke="var(--kp-color-ui-ink)"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M20 7l-4 10h8z" fill="var(--frame-light)" />
          <path d="M20 8l-3.2 8H20z" fill="#fff" opacity=".6" />
          <path
            d="M11 17h18M16 17l4 11 4-11"
            stroke="var(--kp-color-ui-ink)"
            strokeWidth="1"
            opacity=".5"
            fill="none"
          />
        </>
      )}
      {rarity === 'legendary' && (
        <>
          <path
            d="M11 23l-1-12 5 5 5-8 5 8 5-5-1 12z"
            fill="var(--frame-light)"
            stroke="var(--kp-color-ui-ink)"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle
            cx="20"
            cy="18.5"
            r="2.6"
            fill="var(--seal)"
            stroke="var(--kp-color-ui-ink)"
            strokeWidth="1.2"
          />
        </>
      )}
    </svg>
  )
}

/** Couleurs de rareté d'une niche, en variables pour le cadre, la clef et l'alcôve. */
const rarityVars = (rarity: Rarity) =>
  ({
    '--frame': `var(--kp-color-rarity-${rarity}-frame)`,
    '--frame-light': `var(--kp-color-rarity-${rarity}-frame-light)`,
    '--seal': `var(--kp-color-rarity-${rarity}-seal)`,
    '--cloth': `var(--kp-color-rarity-${rarity}-cloth)`,
  }) as CSSProperties

/**
 * Niche en arc d'une relique (normal, choisie, mini). La rareté tient le cadre de l'arc, la
 * clef de voûte, la lumière de l'alcôve et la première ligne ; la catégorie et la provenance
 * passent en pied de niche.
 */
export function RelicNiche({
  name,
  assetName = name,
  category,
  rarity,
  source,
  effect,
  chosen,
  mini,
  onClick,
}: {
  name: string
  /** Nom anglais du tableur, qui donne le slug des images ; `name` peut être traduit. */
  assetName?: string
  category: string
  rarity: Rarity
  source?: string
  effect: string
  chosen?: boolean
  mini?: boolean
  onClick?: () => void
}) {
  const t = useT()
  const rarityLabel = t.labels.rarities[rarity]
  const slug = relicSlug(assetName)
  const provisional = RELIC_ART.has(slug) ? (
    <SpriteSymbol id={`relic-${slug}`} width={mini ? 34 : 72} label={name} />
  ) : (
    <Icon name={CATEGORY_ICON[category] ?? 'relic'} size={mini ? 22 : 44} label={name} />
  )
  const art = (
    <RelicArt
      slug={assetSlug(assetName)}
      size={mini ? 34 : 72}
      label={name}
      fallback={provisional}
    />
  )
  const tier = cx(
    rarity === 'epic' && styles.nicheEpic,
    rarity === 'legendary' && styles.nicheLegendary,
  )
  if (mini) {
    return (
      <span
        className={cx(styles.relicMini, tier)}
        style={rarityVars(rarity)}
        title={`${name} (${rarityLabel}) : ${effect}`}
      >
        {art}
        <span className={styles.relicMiniGem} aria-hidden="true" />
      </span>
    )
  }
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      aria-pressed={onClick ? Boolean(chosen) : undefined}
      onClick={onClick}
      className={cx(styles.niche, tier, chosen && styles.nicheChosen)}
      style={rarityVars(rarity)}
      data-rarity={rarity}
    >
      <Keystone rarity={rarity} />
      <span className={styles.nicheRarity}>{rarityLabel}</span>
      <span className={styles.nicheArt}>{art}</span>
      <span className={styles.nicheName}>{name}</span>
      <span className={styles.nicheEffect}>{effect}</span>
      <span className={styles.nicheMeta}>
        <span>
          <Icon name={CATEGORY_ICON[category] ?? 'relic'} size={14} />
          {t.ui.relicCategories[category as keyof typeof t.ui.relicCategories] ?? category}
        </span>
        {source && <span>{t.ui.relicSource(source)}</span>}
      </span>
      {chosen && <span className={styles.nicheRibbon}>{t.ui.chosen}</span>}
    </Tag>
  )
}

/** Jeton rond d'un bâtiment de la collection. */
export function CollectionToken({
  name,
  faction,
  rarity,
  level,
  fragments,
  needed,
  locked,
  cost,
  selected,
  ready,
  art,
  onClick,
}: {
  name: string
  faction: string
  rarity: string
  level: number
  fragments: number
  needed: number
  locked: boolean
  cost?: number
  selected: boolean
  ready: boolean
  /** Vignette du bâtiment (emplacement `token` du modèle 3D) ; l'initiale sinon. */
  art?: ReactNode
  onClick: () => void
}) {
  const t = useT()
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={`${name}, ${locked ? t.ui.locked : t.ui.level(level)}`}
      className={cx(styles.token, selected && styles.tokenSelected, locked && styles.tokenLocked)}
    >
      <span
        className={cx(styles.tokenDisc, art !== undefined && !locked && styles.tokenDiscArt)}
        style={{ background: art ? undefined : `var(--kp-color-faction-${faction})` }}
      >
        {locked ? (
          <Icon name="lock" size={26} />
        ) : (
          (art ?? <span className={styles.tokenInitial}>{name[0]}</span>)
        )}
        {!locked && <span className={styles.tokenLevel}>{level}</span>}
        <span
          className={styles.tokenSeal}
          style={{ background: `var(--kp-color-rarity-${rarity}-seal)` }}
          aria-hidden="true"
        />
        {ready && <span className={styles.tokenReady} aria-hidden="true" />}
      </span>
      <span className={styles.tokenName}>{name}</span>
      {locked ? (
        <span className={styles.tokenCost}>
          {cost !== undefined ? (
            <>
              <SpriteSymbol id="c-renown" width={14} /> {cost}
            </>
          ) : (
            t.ui.kingdomLocked
          )}
        </span>
      ) : (
        <span className={styles.tokenBar}>
          <span style={{ width: `${Math.min(100, (fragments / Math.max(1, needed)) * 100)}%` }} />
          <small>
            {fragments}/{needed}
          </small>
        </span>
      )}
    </button>
  )
}

export interface RelicRowItem {
  id: string
  name: string
  /** Nom anglais du tableur, qui donne le slug des images. */
  assetName: string
  category: string
  rarity: Rarity
  /** Nom accessible du médaillon : nom, rareté, effet. */
  label: string
  /** Cible de survol de l'écran (`data-target`), pour ouvrir la fiche de la relique. */
  target?: string
}

/**
 * Rangée de médaillons ronds des reliques du royaume (écran de construction). Le liseré du
 * médaillon prend la couleur de rareté ; la fiche s'ouvre au survol ou au focus, gérée par
 * l'écran. `slots` montre les emplacements libres quand les règles fixent un plafond.
 */
export function RelicRow({
  title,
  relics,
  slots,
  className,
}: {
  title: string
  relics: RelicRowItem[]
  slots?: number
  className?: string
}) {
  const empty = Math.max(0, (slots ?? 0) - relics.length)
  if (relics.length === 0 && empty === 0) return null
  return (
    <section className={cx(styles.relicRow, className)} aria-label={title}>
      <h2 className={styles.relicRowTitle}>{title}</h2>
      <div className={styles.relicRowItems}>
        {relics.map((r) => {
          const slug = relicSlug(r.assetName)
          return (
            <button
              key={r.id}
              type="button"
              className={cx(
                styles.relicMedal,
                (r.rarity === 'epic' || r.rarity === 'legendary') && styles.relicMedalGlow,
              )}
              style={rarityVars(r.rarity)}
              aria-label={r.label}
              data-target={r.target}
            >
              <RelicArt
                slug={assetSlug(r.assetName)}
                size={30}
                label=""
                fallback={
                  RELIC_ART.has(slug) ? (
                    <SpriteSymbol id={`relic-${slug}`} width={30} />
                  ) : (
                    <Icon name={CATEGORY_ICON[r.category] ?? 'relic'} size={20} />
                  )
                }
              />
            </button>
          )
        })}
        {Array.from({ length: empty }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: emplacements fixes
          <span key={`empty-${i}`} aria-hidden="true" className={styles.relicMedalEmpty} />
        ))}
      </div>
    </section>
  )
}
