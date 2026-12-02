import type { CSSProperties } from 'react'

/**
 * Icônes définitives déjà livrées dans `public/icons/ui/<name>.svg` (design/ui/asset-slots.json).
 * Tant qu'une icône n'y est pas, <Icon> affiche le symbole provisoire `#i-<name>` du sprite.
 * À l'arrivée d'une icône : déposer le fichier et ajouter son nom ici, aucun écran ne change.
 */
const FINAL_ICONS: ReadonlySet<string> = new Set<string>([])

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
  if (FINAL_ICONS.has(name)) {
    return (
      // biome-ignore lint/performance/noImgElement: SVG d'interface, pas d'optimisation d'image utile
      <img
        src={`/icons/ui/${name}.svg`}
        width={size}
        height={size}
        alt={label ?? ''}
        className={className}
        style={style}
      />
    )
  }
  const use = <use href={`${SPRITE}#i-${name}`} />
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
