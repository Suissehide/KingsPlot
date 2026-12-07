'use client'

import type { PlayableFaction } from '@kingsplot/engine'
import {
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useT } from '@/i18n'
import { factionEmblemUrl } from '@/lib/assets'
import { Icon } from './icon'
import styles from './kingdom-banner.module.css'
import { cx } from './kit'

export type KingdomBannerState = 'idle' | 'selected' | 'locked' | 'locked-selected'

/** Glyphes provisoires des emblèmes (cadre de 100 × 100), repris de la maquette. */
export const FACTION_GLYPHS: Record<PlayableFaction, ReactNode> = {
  crown: (
    <>
      <path d="M22 66l-8-38 22 18 14-30 14 30 22-18-8 38z" />
      <rect x="22" y="70" width="56" height="9" rx="2" />
    </>
  ),
  dwarves: (
    <>
      <path d="M8 80l26-46 13 20 13-18 32 44z" />
      <path d="M50 12l9 9-9 9-9-9z" />
    </>
  ),
  elves: (
    <>
      <path d="M50 10c27 19 31 50 0 80-31-30-27-61 0-80z" />
      <path d="M50 26v56M50 46l-13-10M50 60l14-11" fill="none" strokeWidth="3" />
    </>
  ),
  necropolis: (
    <>
      <path d="M50 12c-20 0-32 13-32 30 0 11 5 18 12 23v13h40V65c7-5 12-12 12-23 0-17-12-30-32-30z" />
      <circle cx="38" cy="44" r="7" className={styles.ink} />
      <circle cx="62" cy="44" r="7" className={styles.ink} />
      <path d="M42 78v-9M50 78v-9M58 78v-9" strokeWidth="2.5" />
    </>
  ),
}

const CLOTH = 'M20 30H200V560L110 492L20 560Z'
const LOZENGES = [50, 80, 110, 140, 170]

/**
 * L'emblème peint (`icons/factions/<faction>.png`) n'est affiché qu'une fois chargé : tant
 * qu'il manque ou ne charge pas, le glyphe provisoire reste en place.
 */
export function useFactionEmblem(faction: PlayableFaction): string | null {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    const url = factionEmblemUrl(faction)
    const img = new Image()
    let alive = true
    img.onload = () => alive && setSrc(url)
    img.src = url
    return () => {
      alive = false
    }
  }, [faction])
  return src
}

/** Largeur utile du nom dans le repère de la bannière (entre les liserés brodés). */
const NAME_MAX = 140

/**
 * Resserre le nom s'il dépasse la largeur utile, une fois la police chargée : un nom long
 * (« Nécropole ») reste ainsi dans le tissu quelle que soit la police d'affichage.
 */
function useFittedName(name: string) {
  const ref = useRef<SVGTextElement>(null)
  useLayoutEffect(() => {
    let alive = true
    const fit = () => {
      const el = ref.current
      if (!alive || !el || !name) return
      el.removeAttribute('textLength')
      el.removeAttribute('lengthAdjust')
      if (el.getComputedTextLength() > NAME_MAX) {
        el.setAttribute('textLength', String(NAME_MAX))
        el.setAttribute('lengthAdjust', 'spacingAndGlyphs')
      }
    }
    fit()
    void document.fonts?.ready.then(fit)
    return () => {
      alive = false
    }
  }, [name])
  return ref
}

/**
 * Bannière suspendue d'un royaume (écran Choix du royaume), dessinée en SVG 220 × 590 dans un
 * bouton radio. Le nom accessible vient du bouton : le SVG est décoratif.
 */
export function KingdomBanner({
  faction,
  name,
  state,
  unlockCost,
  className,
  ...props
}: Omit<ComponentProps<'button'>, 'children'> & {
  faction: PlayableFaction
  name: string
  state: KingdomBannerState
  unlockCost: number
}) {
  const locked = state === 'locked' || state === 'locked-selected'
  const selected = state === 'selected' || state === 'locked-selected'
  const emblem = useFactionEmblem(faction)
  const nameRef = useFittedName(name)
  const t = useT()

  return (
    // biome-ignore lint/a11y/useSemanticElements: bannière dessinée, radio ARIA voulu par la spécification
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={locked ? `${name}, ${t.ui.locked}, ${unlockCost} ${t.ui.renown}` : name}
      {...props}
      className={cx(styles.banner, selected && styles.selected, locked && styles.locked, className)}
      style={
        locked ? undefined : ({ '--cloth': `var(--kp-color-faction-${faction})` } as CSSProperties)
      }
    >
      <svg aria-hidden="true" viewBox="0 0 220 590" className={styles.svg}>
        <path d="M48 14v20M172 14v20" className={styles.loops} strokeWidth="12" />
        <path
          d="M42 14v20M54 14v20M166 14v20M178 14v20"
          className={styles.inkStroke}
          strokeWidth="1.5"
        />
        {selected && (
          <path d={CLOTH} className={styles.outline} strokeWidth="10" strokeLinejoin="round" />
        )}
        <path d={CLOTH} className={styles.cloth} strokeWidth="2" strokeLinejoin="round" />
        <path d="M21 31H199V58H21Z" className={styles.dark} />
        <path d="M21 58H199" className={styles.goldStroke} strokeWidth="2" />
        {LOZENGES.map((x) => (
          <path key={x} d={`M${x} 36l6 8-6 8-6-8z`} className={styles.gold} strokeWidth="1" />
        ))}
        <path
          d="M32 70H188V538L110 478L32 538Z"
          className={styles.goldLine}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M38 76H182V527L110 470L38 527Z"
          className={styles.goldLine}
          strokeWidth="1"
          opacity=".6"
          strokeLinejoin="round"
        />
        <circle cx="110" cy="190" r="70" className={styles.medallion} strokeWidth="3" />
        <circle
          cx="110"
          cy="190"
          r="62"
          className={styles.goldLine}
          strokeWidth="1"
          strokeDasharray="2 5"
        />
        <g className={styles.emblem}>
          {emblem ? (
            <image href={emblem} x="60" y="140" width="100" height="100" />
          ) : (
            <g
              transform="translate(60 140)"
              className={styles.glyph}
              strokeWidth="1.6"
              strokeLinejoin="round"
            >
              {FACTION_GLYPHS[faction]}
            </g>
          )}
        </g>
        {locked && (
          <g
            transform="translate(86 164) scale(2)"
            className={styles.padlock}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="5" y="10.5" width="14" height="10" rx="2" />
            <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
          </g>
        )}
        <text ref={nameRef} x="110" y="318" textAnchor="middle" className={styles.name}>
          {name}
        </text>
        <path d="M60 336H98M122 336H160" className={styles.goldStroke} strokeWidth="1.5" />
        <path d="M110 329l7 7-7 7-7-7z" className={styles.gold} strokeWidth="1" />
        {locked && (
          <g>
            <rect x="62" y="372" width="96" height="34" rx="3" className={styles.costPlate} />
            <path
              d="M84 380l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z"
              className={styles.star}
              strokeWidth="1"
            />
            <text x="122" y="397" textAnchor="middle" className={styles.cost}>
              {unlockCost}
            </text>
          </g>
        )}
        <path d="M20 560v16M200 560v16" className={styles.inkStroke} strokeWidth="1.5" />
        <circle cx="20" cy="580" r="6" className={styles.gold} strokeWidth="1.5" />
        <circle cx="200" cy="580" r="6" className={styles.gold} strokeWidth="1.5" />
        <rect x="4" y="4" width="212" height="13" rx="6.5" className={styles.rod} strokeWidth="2" />
        <circle cx="6" cy="10.5" r="8" className={styles.gold} strokeWidth="2" />
        <circle cx="214" cy="10.5" r="8" className={styles.gold} strokeWidth="2" />
        {state === 'selected' && (
          <g>
            <circle cx="184" cy="52" r="19" className={styles.checkDisc} strokeWidth="2" />
            <path
              d="M175 52l6 6 11-12"
              className={styles.checkMark}
              strokeWidth="3.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}
      </svg>
    </button>
  )
}

/** Plus petite taille du nom de l'étendard avant l'ellipse, en fraction de la taille de base. */
const NAME_MIN_SCALE = 0.75

/**
 * Resserre un nom en HTML qui déborde de sa boîte : la taille descend jusqu'à
 * `NAME_MIN_SCALE`, puis l'ellipse du CSS prend le relais.
 */
function useFittedText(text: string) {
  const ref = useRef<HTMLSpanElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: le texte change la largeur à mesurer
  useLayoutEffect(() => {
    let alive = true
    const refit = () => {
      const el = ref.current
      if (!alive || !el) return
      el.style.fontSize = ''
      const base = Number.parseFloat(getComputedStyle(el).fontSize)
      if (!base || el.scrollWidth <= el.clientWidth) return
      const scale = Math.max(NAME_MIN_SCALE, el.clientWidth / el.scrollWidth)
      el.style.fontSize = `${Math.floor(base * scale * 10) / 10}px`
    }
    refit()
    void document.fonts?.ready.then(refit)
    return () => {
      alive = false
    }
  }, [text])
  return ref
}

/** Bord bas du tissu de l'étendard : dents de 20 de large et 10 de haut, de droite à gauche. */
const OPPONENT_CLOTH = (() => {
  let d = 'M20 16H380V82'
  for (let x = 380; x > 20; x -= 20) d += `L${x - 10} 92L${x - 20} 82`
  return `${d}Z`
})()

/**
 * Étendard du prochain adversaire (écran de construction), suspendu au bord haut de l'écran
 * à la couleur de sa faction. SVG décoratif de 400 × 100, textes en HTML par-dessus ; le
 * groupe est nommé par `label`. Il se déroule à chaque nouvelle manche, sauf si `still`.
 */
export function OpponentBanner({
  faction,
  name,
  factionName,
  caption,
  elite,
  eliteLabel,
  label,
  still,
  className,
}: {
  faction: PlayableFaction
  name: string
  factionName: string
  caption: string
  elite: boolean
  eliteLabel: string
  label: string
  still?: boolean
  className?: string
}) {
  const emblem = useFactionEmblem(faction)
  const nameRef = useFittedText(name)
  return (
    // biome-ignore lint/a11y/useSemanticElements: groupe nommé voulu par la spécification du HUD
    <div
      role="group"
      aria-label={label}
      className={cx(styles.opponent, still && styles.opponentStill, className)}
      style={{ '--cloth': `var(--kp-color-faction-${faction})` } as CSSProperties}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 400 100"
        preserveAspectRatio="none"
        className={styles.opponentSvg}
      >
        <path d="M44 6v12M356 6v12" className={styles.opponentStraps} strokeWidth="12" />
        <path d={OPPONENT_CLOTH} className={styles.cloth} strokeWidth="2" strokeLinejoin="round" />
        <path d="M21 17H379V26H21Z" className={styles.dark} />
        <path d="M21 26.75H379" className={styles.goldStroke} strokeWidth="1.5" />
        <path
          d="M28 76V32H372V76"
          className={styles.goldLine}
          strokeWidth="1"
          opacity=".55"
          fill="none"
        />
        <g className={styles.opponentCrest}>
          <circle cx="62" cy="54" r="21" className={styles.opponentCrestDisc} strokeWidth="2" />
          {emblem ? (
            <image href={emblem} x="45" y="37" width="34" height="34" />
          ) : (
            <g
              transform="translate(47 39) scale(.3)"
              className={styles.glyph}
              strokeWidth="4"
              strokeLinejoin="round"
            >
              {FACTION_GLYPHS[faction]}
            </g>
          )}
        </g>
        <rect x="4" y="2" width="392" height="11" rx="5.5" className={styles.opponentRod} />
        <circle cx="7" cy="7.5" r="7" className={styles.gold} strokeWidth="2" />
        <circle cx="393" cy="7.5" r="7" className={styles.gold} strokeWidth="2" />
      </svg>
      <span className={styles.opponentText}>
        <span className={styles.opponentCaption}>{caption}</span>
        <span ref={nameRef} className={styles.opponentName}>
          {name}
        </span>
        <span className={styles.opponentFaction}>{factionName}</span>
      </span>
      {elite && (
        <span className={styles.opponentElite}>
          <Icon name="crown" size={13} />
          {eliteLabel}
        </span>
      )}
    </div>
  )
}
