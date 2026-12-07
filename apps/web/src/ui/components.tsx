'use client'

import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { useT } from '@/i18n'
import { Icon, SpriteSymbol } from './icon'
import styles from './ui.module.css'

/* Composants d'interface de docs/DESIGN.md §4. Les couleurs viennent des jetons `--kp-*`. */

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>

/** Ruban à encoches, réservé à l'action majeure de l'écran (Combattre, Lancer). */
export function RibbonButton({
  icon,
  children,
  className,
  ...props
}: ButtonProps & { icon?: string }) {
  return (
    <button type="button" {...props} className={cx(styles.ribbon, className)}>
      <span aria-hidden="true" className={styles.ribbonFill} />
      <span className={styles.ribbonLabel}>
        <span aria-hidden="true" className={styles.lozenge} />
        {icon && <Icon name={icon} size={26} />}
        {children}
        <span aria-hidden="true" className={styles.lozenge} />
      </span>
    </button>
  )
}

export type PlateIntent = 'buy' | 'reroll' | 'neutral' | 'danger' | 'primary'

/** Plaque gravée ; la couleur dit l'intention. Peut porter une icône et un coût en Sceaux. */
export function PlateButton({
  intent = 'neutral',
  icon,
  cost,
  small,
  children,
  className,
  ...props
}: ButtonProps & { intent?: PlateIntent; icon?: string; cost?: number; small?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(styles.plate, styles[`plate_${intent}`], small && styles.plateSmall, className)}
    >
      {icon && <Icon name={icon} size={18} />}
      <span>{children}</span>
      {cost !== undefined && <SealCoin value={cost} size={30} className={styles.cost} />}
    </button>
  )
}

const WAX =
  'M96.08 55.35Q97.90 64.82 91.54 72.01Q85.18 79.20 78.86 85.96Q72.54 92.73 63.37 93.97Q54.20 95.21 44.63 96.75Q35.06 98.29 28.89 90.59Q22.71 82.88 13.41 78.54Q4.12 74.20 5.33 64.12Q6.55 54.04 4.70 44.73Q2.86 35.42 8.69 27.99Q14.52 20.55 20.92 13.79Q27.33 7.03 36.60 6.29Q45.87 5.54 55.51 3.270Q65.16 1.00 71.15 9.15Q77.15 17.29 86.32 21.65Q95.50 26.00 94.88 35.94Q94.26 45.89 96.08 55.35Z'

/**
 * Sceau de cire portant une somme en Sceaux (prix d'un chariot, trésor du HUD, coût d'une
 * relance) : la cire dit la monnaie, le chiffre est gravé dedans. `short` : on ne peut pas payer.
 */
export function SealCoin({
  value,
  size = 34,
  short,
  label,
  className,
  valueScale = 0.5,
}: {
  value: ReactNode
  size?: number
  /** Taille du chiffre, en fraction du sceau. */
  valueScale?: number
  short?: boolean
  label?: string
  className?: string
}) {
  const t = useT()
  return (
    <span
      className={cx(styles.sealCoin, short && styles.sealShort, className)}
      style={{ width: size, height: size, fontSize: Math.round(size * valueScale) }}
      role="img"
      aria-label={`${value} ${label ?? t.labels.seals}`}
    >
      <svg aria-hidden="true" viewBox="0 0 100 100" className={styles.sealWax}>
        <path d={WAX} className={styles.sealBlob} />
        <circle cx="50" cy="50" r="31" className={styles.sealDisc} />
        <path d="M22 30c4-7 11-12 19-14" className={styles.sealShine} />
      </svg>
      <span aria-hidden="true" className={styles.sealValue}>
        {value}
      </span>
    </span>
  )
}

/** Médaillon à icône seule (pause, options, vitesse) ; `label` devient l'aria-label. */
export function RoundButton({
  icon,
  label,
  active,
  size = 46,
  children,
  className,
  ...props
}: ButtonProps & { icon?: string; label: string; active?: boolean; size?: number }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      {...props}
      className={cx(styles.round, active && styles.roundActive, className)}
      style={{ width: size, height: size }}
    >
      {icon ? <Icon name={icon} size={Math.round(size * 0.46)} /> : children}
    </button>
  )
}

/** Parchemin à double filet, ornements de laiton aux quatre coins. */
export function Panel({
  title,
  children,
  className,
}: {
  title?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cx(styles.panel, className)}>
      {(['tl', 'tr', 'bl', 'br'] as const).map((corner) => (
        <SpriteSymbol
          key={corner}
          id="ornament-corner"
          width={18}
          className={cx(styles.corner, styles[`corner_${corner}`])}
        />
      ))}
      {title && <PanelHeader>{title}</PanelHeader>}
      <div className={styles.panelBody}>{children}</div>
    </section>
  )
}

export function PanelHeader({ children }: { children: ReactNode }) {
  return (
    <header className={styles.panelHeader}>
      <span aria-hidden="true" className={styles.pennon} />
      <h2>{children}</h2>
    </header>
  )
}

/** Choix exclusif en petites plaques (vitesse de combat…). */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset className={styles.segmented}>
      <legend className={styles.srOnly}>{label}</legend>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          className={o.value === value ? styles.segmentOn : styles.segment}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </fieldset>
  )
}

/**
 * Barre de PV incrustée, valeur centrée. En combat, `trailHp` (PV un instant plus tôt) laisse une
 * traînée claire qui rattrape la barre après un coup ; sous un quart des PV, la barre bat.
 */
export function HpBar({
  hp,
  maxHp,
  width = 220,
  mirrored = false,
  trailHp,
}: {
  hp: number
  maxHp: number
  width?: number | string
  /** La barre se vide vers la gauche (royaume placé à droite). */
  mirrored?: boolean
  trailHp?: number
}) {
  const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)))
  const trail = Math.max(ratio, Math.min(1, (trailHp ?? hp) / Math.max(1, maxHp)))
  const shown = Math.ceil(Math.max(0, hp))
  const t = useT()
  return (
    <div
      role="progressbar"
      aria-label={t.ui.hitPoints}
      aria-valuemin={0}
      aria-valuemax={maxHp}
      aria-valuenow={shown}
      className={cx(
        styles.hpBar,
        mirrored && styles.hpMirrored,
        hp > 0 && ratio <= 0.25 && styles.hpLow,
      )}
      style={{ width }}
    >
      {trail > ratio && (
        <div className={styles.hpTrail} style={{ width: `calc(${trail * 100}% - 4px)` }} />
      )}
      <div className={styles.hpFill} style={{ width: `calc(${ratio * 100}% - 4px)` }} />
      <span className={styles.hpText}>
        {shown} / {maxHp}
      </span>
    </div>
  )
}

/** Bouclier portant la valeur d'Armure. */
export function ArmorShield({
  value,
  size = 30,
  className,
}: {
  value: number
  size?: number
  className?: string
}) {
  const t = useT()
  return (
    <div
      role="img"
      aria-label={`${t.labels.armor} ${value}`}
      className={cx(styles.shield, className)}
      style={{ fontSize: Math.round(size * 0.45) }}
    >
      <svg aria-hidden="true" width={size} height={size * 1.15} viewBox="0 0 24 28">
        <path
          d="M12 1.5 21.5 5v8c0 6.5-4.2 11-9.5 13.5C6.7 24 2.5 19.5 2.5 13V5z"
          fill="var(--kp-color-status-armor)"
          stroke="var(--kp-color-ui-ink-soft)"
          strokeWidth="1.4"
        />
      </svg>
      <span className={styles.onMap}>{value}</span>
    </div>
  )
}

/** Icône de chaque statut du moteur dans le sprite provisoire. */
export const STATUS_ICONS = {
  burn: 'flame',
  plague: 'plague',
  siege: 'siege',
  morale: 'moral',
  vigilance: 'watch',
  smoke: 'smoke',
  fervor: 'fervor',
  stun: 'stun',
} as const

export type StatusId = keyof typeof STATUS_ICONS

/** Fanion à la couleur du statut : icône + charges. */
export function StatusPennant({
  status,
  charges,
  label,
}: {
  status: StatusId
  charges: number
  label: string
}) {
  return (
    <div role="img" aria-label={`${label} ${charges}`} className={styles.pennant}>
      <svg
        aria-hidden="true"
        width="40"
        height="58"
        viewBox="0 0 40 58"
        className={styles.pennantFlag}
      >
        <path
          d="M4 2h32v42l-16 12-16-12z"
          fill={`var(--kp-color-status-${status})`}
          stroke="var(--kp-color-ui-ink-soft)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M2 3h36"
          stroke="var(--kp-color-rarity-common-frame)"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </svg>
      <span className={styles.pennantContent}>
        <Icon name={STATUS_ICONS[status]} size={18} />
        <span className={styles.onMap}>{charges}</span>
      </span>
    </div>
  )
}

/** Jeton rond de ressource + stock, posé sur la carte. Rouge quand la ressource est à sec. */
export function ResourceCounter({
  resource,
  amount,
  label,
}: {
  resource: 'food' | 'gold' | 'wood' | 'stone'
  amount: number
  label: string
}) {
  const empty = amount < 1
  return (
    <div className={styles.resource}>
      <span
        className={styles.resourceToken}
        style={{ background: `var(--kp-color-resource-${resource})` }}
      >
        <Icon name={resource} size={19} label={label} />
      </span>
      <span className={cx(styles.onMap, styles.resourceAmount, empty && styles.resourceEmpty)}>
        {Math.floor(amount)}
      </span>
    </div>
  )
}

/** Icône pleine + nombre posés sur la carte (manche, vies, victoires, Sceaux, Renommée). */
export function HudCounter({
  symbol,
  value,
  label,
}: {
  symbol: string
  value: ReactNode
  label: string
}) {
  return (
    <div className={styles.hudCounter}>
      <SpriteSymbol id={symbol} width={28} label={label} />
      <span className={styles.onMap}>{value}</span>
    </div>
  )
}

export type FactionId = 'neutral' | 'crown' | 'dwarves' | 'elves' | 'necropolis'

/** Étendard planté à côté d'un domaine : bannière de faction, nom, PV, Armure, statuts. */
export function KingdomStandard({
  faction,
  name,
  hp,
  maxHp,
  armor,
  children,
}: {
  faction: FactionId
  name: string
  hp: number
  maxHp: number
  armor: number
  /** Fanions de statut, posés à droite de la bannière. */
  children?: ReactNode
}) {
  return (
    <div className={styles.standard}>
      <div className={styles.standardPole}>
        <span aria-hidden="true" className={styles.standardBar} />
        <div
          className={styles.standardBanner}
          style={{ background: `var(--kp-color-faction-${faction})` }}
        >
          <SpriteSymbol id={`banner-${faction}`} width={48} />
          <span className={styles.standardName}>{name}</span>
          <HpBar hp={hp} maxHp={maxHp} width={128} />
          <ArmorShield value={armor} size={24} />
        </div>
      </div>
      {children && <div className={styles.standardStatuses}>{children}</div>}
    </div>
  )
}

/**
 * Chrono du combat : médaillon de laiton, une graduation par seconde jusqu'à la limite de
 * sécurité du moteur (`end`). Les graduations écoulées s'allument ; les dix dernières
 * secondes passent au rouge.
 */
export function CombatClock({ seconds, end }: { seconds: number; end: number }) {
  const t = useT()
  const shown = Math.min(end, Math.floor(seconds))
  const marks = Math.max(1, Math.round(end))
  const late = end - seconds <= 10
  const R = 40
  return (
    <div
      role="img"
      aria-label={t.ui.combatClock(shown, end)}
      className={cx(styles.clock, late && styles.clockLate)}
    >
      <svg aria-hidden="true" viewBox="-50 -50 100 100" className={styles.clockFace}>
        <circle r="48" className={styles.clockRim} />
        <circle r="34" className={styles.clockInner} />
        {Array.from({ length: marks }, (_, i) => {
          const a = (i / marks) * Math.PI * 2 - Math.PI / 2
          const major = i % 5 === 0
          const r0 = major ? R - 7 : R - 4
          return (
            <line
              // biome-ignore lint/suspicious/noArrayIndexKey: graduations fixes
              key={i}
              x1={(Math.cos(a) * r0).toFixed(2)}
              y1={(Math.sin(a) * r0).toFixed(2)}
              x2={(Math.cos(a) * R).toFixed(2)}
              y2={(Math.sin(a) * R).toFixed(2)}
              className={i < seconds ? styles.clockMarkOn : styles.clockMark}
              strokeWidth={major ? 2.4 : 1.6}
            />
          )
        })}
      </svg>
      <span className={styles.clockValue}>{shown}</span>
    </div>
  )
}

function cx(...names: (string | false | undefined)[]): string {
  return names.filter(Boolean).join(' ')
}

/**
 * Plaque gravée de la campagne (écran de construction) : médaillon de manche, vies, piste de
 * victoires. Un seul nom accessible (`label`) ; cœurs et losanges sont décoratifs. `fresh`
 * rejoue le dernier changement à l'arrivée : losange gagné qui se remplit, cœur perdu qui se vide.
 */
export function CampaignPlate({
  round,
  roundLabel,
  lives,
  maxLives,
  wins,
  goal,
  winsLabel,
  label,
  fresh,
  className,
}: {
  round: number
  roundLabel: string
  lives: number
  maxLives: number
  wins: number
  goal: number
  winsLabel: string
  label: string
  fresh?: 'win' | 'loss'
  className?: string
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: groupe nommé voulu par la spécification du HUD
    <div role="group" aria-label={label} className={cx(styles.campaign, className)}>
      <span aria-hidden="true" className={styles.campaignMedal}>
        <span className={styles.campaignMedalLabel}>{roundLabel}</span>
        <span className={styles.campaignMedalValue}>{round}</span>
      </span>
      <span aria-hidden="true" className={styles.campaignLives}>
        {Array.from({ length: maxLives }, (_, i) => {
          const lost = fresh === 'loss' && i === lives
          return (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: cœurs fixes
              key={i}
              className={cx(styles.campaignHeart, lost && styles.campaignHeartLost)}
            >
              <SpriteSymbol id={i < lives ? 'c-heart' : 'c-heart-empty'} width={22} />
              {lost && <SpriteSymbol id="c-heart" width={22} className={styles.campaignFading} />}
            </span>
          )
        })}
      </span>
      <span aria-hidden="true" className={styles.campaignRule} />
      <span aria-hidden="true" className={styles.campaignWins}>
        <span className={styles.campaignWinsLine}>
          <span className={styles.campaignWinsLabel}>{winsLabel}</span>
          <span className={styles.campaignWinsValue}>
            {wins} / {goal}
          </span>
        </span>
        <span className={styles.campaignTrack}>
          {Array.from({ length: goal }, (_, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: losanges fixes
              key={i}
              className={cx(
                styles.campaignPip,
                i < wins && styles.campaignPipWon,
                fresh === 'win' && i === wins - 1 && styles.campaignPipFresh,
              )}
            />
          ))}
        </span>
      </span>
    </div>
  )
}
