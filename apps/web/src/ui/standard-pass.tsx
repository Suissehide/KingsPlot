'use client'

import type { PlayableFaction } from '@kingsplot/engine'
import { useRouter } from 'next/navigation'
import { type AnimationEvent, type CSSProperties, useCallback, useEffect, useRef } from 'react'
import { create } from 'zustand'
import { type Messages, useT } from '@/i18n'
import { sfx } from '@/lib/sfx'
import { useGame } from '@/state/store'
import { FACTION_GLYPHS, useFactionEmblem } from './kingdom-banner'
import glyphStyles from './kingdom-banner.module.css'
import { cx } from './kit'
import styles from './standard-pass.module.css'

/*
 * Passage de l'étendard : entre deux écrans, l'étendard du royaume traverse l'écran porté sur
 * sa hampe. Le tissu couvre tout l'écran le temps de changer de page, puis repart de l'autre
 * côté. En avant, il passe de droite à gauche ; en retour (vers le menu), de gauche à droite.
 * Le nom de l'écran d'arrivée est brodé sous le médaillon.
 */

type Phase = 'idle' | 'cover' | 'hold' | 'reveal'

interface PassState {
  phase: Phase
  title: string
  back: boolean
  /** Couleurs imposées (royaume qu'on vient de choisir), sinon celles de la run. */
  faction: PlayableFaction | null
  /** Fin de l'animation en cours (couverture ou départ). */
  settle: (() => void) | null
}

const usePass = create<PassState>(() => ({
  phase: 'idle',
  title: '',
  back: false,
  faction: null,
  settle: null,
}))

/** Temps minimum où le tissu reste immobile, pour que le nom se lise. */
const HOLD_MS = 280
/** Garde-fou si une animation ne se termine pas (onglet en arrière-plan, CSS absent). */
const ANIMATION_GUARD_MS = 1200
/** Délai maximum d'attente de la nouvelle page. */
const ROUTE_GUARD_MS = 2500

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const frames = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  )

/** Lance la phase et attend la fin de son animation. */
function play(phase: 'cover' | 'reveal'): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(guard)
      if (usePass.getState().settle === done) usePass.setState({ settle: null })
      resolve()
    }
    const guard = setTimeout(done, ANIMATION_GUARD_MS)
    usePass.setState({ phase, settle: done })
  })
}

export interface PassOptions {
  /** Nom de l'écran d'arrivée, brodé sur le tissu. */
  title: string
  /** Retour en arrière : l'étendard passe de gauche à droite. */
  back?: boolean
  /** Royaume dont l'étendard passe ; par défaut celui de la run. */
  faction?: PlayableFaction
}

/**
 * Fait passer l'étendard et exécute `action` pendant que l'écran est couvert. L'action peut
 * rendre une promesse (changement de page) : le tissu attend qu'elle soit tenue.
 */
export async function passStandard(
  action: () => void | Promise<void>,
  { title, back = false, faction }: PassOptions,
): Promise<void> {
  if (usePass.getState().phase !== 'idle') return
  usePass.setState({ title, back, faction: faction ?? null })
  sfx.play('banner', { pan: back ? -0.2 : 0.2 })
  await play('cover')
  usePass.setState({ phase: 'hold' })
  const held = wait(HOLD_MS)
  try {
    await action()
  } finally {
    await held
    // Laisse le nouvel écran se peindre sous le tissu avant de le découvrir
    await frames()
    await play('reveal')
    usePass.setState({ phase: 'idle' })
  }
}

/** Vrai pendant le passage : le jeu attend (combat en pause) que l'écran soit découvert. */
export function useStandardPassing(): boolean {
  return usePass((s) => s.phase !== 'idle')
}

/** Nom d'écran d'une adresse de l'application, pour le tissu. */
export function screenTitle(href: string, t: Messages, round?: number): string {
  const [path, query = ''] = href.split('?')
  switch (path) {
    case '/':
      return 'KingsPlot'
    case '/run/new':
      return t.chooseKingdom.title
    case '/run':
      return round ? t.run.round(round) : t.menu.continue
    case '/run/end':
      return t.runEnd.summary
    case '/kingdom':
      return query.includes('tab=codex') ? t.menu.codex : t.kingdom.title
    case '/options':
      return t.menu.options
    default:
      return 'KingsPlot'
  }
}

function currentHref() {
  return window.location.pathname + window.location.search
}

/** Attend que l'adresse affichée soit `href` (Next la change une fois la page montée). */
export function arrivedAt(href: string): Promise<void> {
  return new Promise((resolve) => {
    const start = performance.now()
    const tick = () => {
      if (currentHref() === href || performance.now() - start > ROUTE_GUARD_MS) resolve()
      else requestAnimationFrame(tick)
    }
    tick()
  })
}

/** Navigation avec passage de l'étendard. Retour vers le menu : passage inversé. */
export function useStandardRouter() {
  const router = useRouter()
  const t = useT()
  const round = useGame((s) => s.run?.round)
  return useCallback(
    (
      href: string,
      options: {
        back?: boolean
        replace?: boolean
        /** Nom brodé, si celui de l'adresse ne convient pas. */
        title?: string
        /** Action à faire sous le tissu, avant de changer de page. */
        before?: () => void
        faction?: PlayableFaction
      } = {},
    ) => {
      const back = options.back ?? href === '/'
      return passStandard(
        () => {
          options.before?.()
          if (currentHref() === href) return
          if (options.replace) router.replace(href)
          else router.push(href)
          return arrivedAt(href)
        },
        { title: options.title ?? screenTitle(href, t, round), back, faction: options.faction },
      )
    },
    [router, t, round],
  )
}

function useReducedMotion(): boolean {
  const option = useGame((s) => s.options.reducedMotion)
  const media = useRef(false)
  useEffect(() => {
    media.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }, [])
  return option || media.current
}

/** Losanges brodés de la bande du haut, comme sur la bannière du choix du royaume. */
const LOZENGES = Array.from({ length: 40 }, (_, i) => i)

const FALLBACK_FACTION: PlayableFaction = 'crown'

/** L'étendard lui-même, posé une fois dans la mise en page racine. */
export function StandardPass() {
  const phase = usePass((s) => s.phase)
  const title = usePass((s) => s.title)
  const back = usePass((s) => s.back)
  const forced = usePass((s) => s.faction)
  const current = useGame(
    (s) => (s.run?.faction ?? s.summary?.run.faction ?? FALLBACK_FACTION) as PlayableFaction,
  )
  const faction = forced ?? current
  const emblem = useFactionEmblem(faction)
  const reduced = useReducedMotion()

  if (phase === 'idle') return null

  const onAnimationEnd = (e: AnimationEvent) => {
    if (e.target === e.currentTarget) usePass.getState().settle?.()
  }

  return (
    <div className={styles.overlay} aria-hidden="true">
      <div
        className={cx(
          styles.standard,
          styles[phase],
          back && styles.back,
          reduced && styles.reduced,
        )}
        style={{ '--cloth': `var(--kp-color-faction-${faction})` } as CSSProperties}
        onAnimationEnd={onAnimationEnd}
      >
        <div className={styles.pole}>
          <svg aria-hidden="true" viewBox="0 0 40 70" className={styles.finial}>
            <path d="M20 2L30 34L20 44L10 34Z" />
            <path d="M8 50H32V58H8Z" />
          </svg>
        </div>
        <div className={styles.cloth}>
          <div className={styles.folds} />
          <div className={styles.band}>
            {LOZENGES.map((i) => (
              <span key={i} className={styles.lozenge} />
            ))}
          </div>
          <div className={styles.field}>
            <svg aria-hidden="true" viewBox="0 0 160 160" className={styles.medallion}>
              <circle cx="80" cy="80" r="70" className={styles.disc} strokeWidth="3" />
              <circle
                cx="80"
                cy="80"
                r="62"
                className={styles.ring}
                strokeWidth="1"
                strokeDasharray="2 5"
              />
              {emblem ? (
                <image href={emblem} x="30" y="30" width="100" height="100" />
              ) : (
                <g
                  transform="translate(30 30)"
                  className={cx(glyphStyles.glyph, styles.glyph)}
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                >
                  {FACTION_GLYPHS[faction]}
                </g>
              )}
            </svg>
            <p className={styles.title}>{title}</p>
            <svg aria-hidden="true" viewBox="0 0 120 16" className={styles.flourish}>
              <path d="M4 8H50M70 8H116" strokeWidth="1.5" />
              <path d="M60 1l7 7-7 7-7-7z" />
            </svg>
          </div>
        </div>
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className={styles.tail}
        >
          <path d="M0 0H100L46 50L100 100H0Z" />
        </svg>
      </div>
    </div>
  )
}
