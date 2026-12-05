import type { CSSProperties } from 'react'

/**
 * Icônes définitives : sprite `public/icons/ui.svg`, copié de `design/ui/icons/ui.svg`
 * (sources une par une dans `design/ui/icons/ui/<name>.svg`, voir asset-slots.json).
 * Servies par <use> pour garder `currentColor`. Une icône absente de cette liste
 * affiche le symbole provisoire `#i-<name>` du sprite des provisoires.
 */
const FINAL_ICONS: ReadonlySet<string> = new Set<string>([
  'food',
  'gold',
  'wood',
  'stone',
  'seal',
  'heart',
  'shield',
  'sword',
  'clock',
  'aim',
  'crit',
  'flame',
  'plague',
  'siege',
  'moral',
  'watch',
  'smoke',
  'fervor',
  'stun',
  'reroll',
  'lock',
  'pin',
  'rotate',
  'pause',
  'play',
  'ff',
  'skip',
  'gear',
  'chest',
  'crown',
  'trophy',
  'book',
  'close',
  'info',
  'arrow',
  'back',
  'check',
  'plus',
  'merge',
  'relic',
  'map',
  'plot',
  'fame',
  'sound',
  'eye-off',
  'hammer',
  'sell',
  'heal',
  'menu',
  'chevron',
  'chevdown',
  'filter',
  'warn',
  'user',
])

const FINAL_SPRITE = '/icons/ui.svg'
const SPRITE = '/icons/placeholders.svg'

interface IconProps {
  /** Identifiant de l'emplacement (`pin`, `food`, `pause`…), sans le préfixe `i-`. */
  name: string
  size?: number
  /** Texte lu par les lecteurs d'écran ; sans lui, l'icône est décorative. */
  label?: string
  className?: string
  style?: CSSProperties
}

/** Icône d'action au trait, en `currentColor`, sur une grille de 24. */
export function Icon({ name, size = 24, label, className, style }: IconProps) {
  const sprite = FINAL_ICONS.has(name) ? FINAL_SPRITE : SPRITE
  const use = <use href={`${sprite}#i-${name}`} />
  return label ? (
    <svg width={size} height={size} className={className} style={style} role="img">
      <title>{label}</title>
      {use}
    </svg>
  ) : (
    <svg width={size} height={size} className={className} style={style} aria-hidden="true">
      {use}
    </svg>
  )
}

/** Symbole quelconque du sprite (compteurs `c-*`, bannières `banner-*`, ornement…). */
export function SpriteSymbol({
  id,
  width,
  height = width,
  label,
  className,
}: {
  id: string
  width: number
  height?: number
  label?: string
  className?: string
}) {
  const use = <use href={`${SPRITE}#${id}`} />
  return label ? (
    <svg width={width} height={height} className={className} role="img">
      <title>{label}</title>
      {use}
    </svg>
  ) : (
    <svg width={width} height={height} className={className} aria-hidden="true">
      {use}
    </svg>
  )
}
