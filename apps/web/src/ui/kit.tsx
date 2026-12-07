'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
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

/** Niche en arc d'une relique (normal, choisie, mini). */
export function RelicNiche({
  name,
  assetName = name,
  category,
  rarityLabel,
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
  rarityLabel: string
  source?: string
  effect: string
  chosen?: boolean
  mini?: boolean
  onClick?: () => void
}) {
  const t = useT()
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
  if (mini) {
    return (
      <span className={styles.relicMini} title={`${name} : ${effect}`}>
        {art}
      </span>
    )
  }
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      aria-pressed={onClick ? Boolean(chosen) : undefined}
      onClick={onClick}
      className={cx(styles.niche, chosen && styles.nicheChosen)}
    >
      <span className={styles.nicheCategory}>
        <Icon name={CATEGORY_ICON[category] ?? 'relic'} size={14} />
        {t.ui.relicCategories[category as keyof typeof t.ui.relicCategories] ?? category}
      </span>
      <span className={styles.nicheArt}>{art}</span>
      <span className={styles.nicheName}>{name}</span>
      <span className={styles.nicheRarity}>
        {rarityLabel}
        {source ? ` · ${source}` : ''}
      </span>
      <span className={styles.nicheEffect}>{effect}</span>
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
