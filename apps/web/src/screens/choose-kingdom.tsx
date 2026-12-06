'use client'

import {
  DEFAULT_RULES,
  META_RULES,
  PLAYABLE_FACTIONS,
  type PlayableFaction,
  RUN_RULES,
  STARTING_PLOT,
} from '@kingsplot/engine'
import { useRouter } from 'next/navigation'
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { FACTION_LABELS, FACTION_PITCH, plotDef, RESOURCE_LABELS } from '@/game/catalog'
import { useGame } from '@/state/store'
import { useHydrated } from '@/state/use-hydrated'
import { Panel, PlateButton, RibbonButton } from '@/ui/components'
import { Icon, SpriteSymbol } from '@/ui/icon'
import { KingdomBanner, type KingdomBannerState } from '@/ui/kingdom-banner'
import { ScreenBar } from '@/ui/kit'
import { World } from '@/ui/world'
import styles from './choose-kingdom.module.css'

const RESOURCES = ['food', 'gold', 'wood', 'stone'] as const

/**
 * Choix du royaume (spécification « Choix du royaume ») : quatre bannières suspendues et, à
 * droite, le panneau de départ du royaume sélectionné, ou son déblocage s'il est verrouillé.
 */
export function ChooseKingdomScreen() {
  const hydrated = useHydrated()
  const router = useRouter()
  const meta = useGame((s) => s.meta)
  const run = useGame((s) => s.run)
  const lastFaction = useGame((s) => s.run?.faction ?? s.summary?.run.faction ?? null)
  const newRun = useGame((s) => s.newRun)
  const buyFaction = useGame((s) => s.buyFaction)
  const [chosen, setChosen] = useState<PlayableFaction>('crown')
  const [confirmReplace, setConfirmReplace] = useState(false)
  const initialised = useRef(false)
  const bannerRefs = useRef<Partial<Record<PlayableFaction, HTMLButtonElement | null>>>({})

  const unlocked = (f: PlayableFaction) => meta.unlockedFactions.includes(f)

  // À l'ouverture : le dernier royaume joué s'il est débloqué, sinon la Couronne.
  useEffect(() => {
    if (!hydrated || initialised.current) return
    initialised.current = true
    if (lastFaction && meta.unlockedFactions.includes(lastFaction)) setChosen(lastFaction)
  }, [hydrated, lastFaction, meta.unlockedFactions])

  // Échap : retour au menu principal.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') router.push('/')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [router])

  const rank = (id: keyof typeof META_RULES.bonuses) =>
    (meta.bonuses[id] ?? 0) * META_RULES.bonuses[id].perRank
  const seals = RUN_RULES.startingSeals + rank('seals')
  const lives = RUN_RULES.lives + rank('lives')
  const plot = plotDef(STARTING_PLOT)
  const [plotW, plotH] = plot.shape.split('x').map(Number) as [number, number]
  const cost = META_RULES.factionCost
  const isLocked = !unlocked(chosen)
  const affordable = meta.renown >= cost

  const select = (f: PlayableFaction) => {
    setChosen(f)
    setConfirmReplace(false)
  }

  const launch = () => {
    if (!hydrated) return
    if (run && !confirmReplace) {
      setConfirmReplace(true)
      return
    }
    newRun(chosen)
    router.push('/run')
  }

  const unlock = () => {
    if (!hydrated || !affordable) return
    buyFaction(chosen)
  }

  const primary = () => (isLocked ? unlock() : launch())

  const onBannerKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = PLAYABLE_FACTIONS.indexOf(chosen)
    let next: PlayableFaction | undefined
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown')
      next = PLAYABLE_FACTIONS[(i + 1) % PLAYABLE_FACTIONS.length]
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')
      next = PLAYABLE_FACTIONS[(i - 1 + PLAYABLE_FACTIONS.length) % PLAYABLE_FACTIONS.length]
    else if (e.key === 'Enter') {
      e.preventDefault()
      primary()
      return
    }
    if (!next) return
    e.preventDefault()
    select(next)
    bannerRefs.current[next]?.focus()
  }

  const bannerState = (f: PlayableFaction): KingdomBannerState => {
    const sel = f === chosen
    if (unlocked(f)) return sel ? 'selected' : 'idle'
    return sel ? 'locked-selected' : 'locked'
  }

  return (
    <World scene="clearing" className={styles.screen}>
      <span aria-hidden="true" className={styles.veil} />
      <ScreenBar back="/" title="Choisis ton royaume" renown={meta.renown} />
      <div className={styles.layout}>
        <div
          role="radiogroup"
          aria-label="Royaume"
          className={styles.banners}
          onKeyDown={onBannerKey}
        >
          {PLAYABLE_FACTIONS.map((f) => (
            <KingdomBanner
              key={f}
              ref={(el) => {
                bannerRefs.current[f] = el
              }}
              faction={f}
              name={FACTION_LABELS[f]}
              state={bannerState(f)}
              unlockCost={cost}
              tabIndex={f === chosen ? 0 : -1}
              onClick={() => select(f)}
              className={styles.banner}
            />
          ))}
        </div>

        <div aria-live="polite" className={styles.panelWrap}>
          <Panel className={styles.panel}>
            <h2 className={styles.kingdomName}>{FACTION_LABELS[chosen]}</h2>
            <p className={styles.identity}>{FACTION_PITCH[chosen]}</p>

            {isLocked ? (
              <>
                <SectionRule>Royaume verrouillé</SectionRule>
                <UnlockProgress value={meta.renown} max={cost} />
                {!affordable && (
                  <p className={styles.alert}>
                    <Icon name="warn" size={20} />
                    <span>
                      Il vous manque {cost - meta.renown} Renommée. Elle se gagne à la fin de chaque
                      run.
                    </span>
                  </p>
                )}
                <PlateButton
                  intent="buy"
                  icon="lock"
                  disabled={!hydrated || !affordable}
                  onClick={unlock}
                  className={styles.unlock}
                >
                  <span className={styles.unlockLabel}>
                    Débloquer
                    <span className={styles.unlockCost}>
                      <SpriteSymbol id="c-renown" width={20} label="Renommée" />
                      {cost}
                    </span>
                  </span>
                </PlateButton>
              </>
            ) : (
              <>
                <SectionRule>Départ</SectionRule>
                <StartRow icon={<SpriteSymbol id="c-seal" width={28} />} label="Sceaux">
                  {seals}
                </StartRow>
                <StartRow icon={<SpriteSymbol id="c-heart" width={28} />} label="Vies">
                  {lives}
                </StartRow>
                <StartRow icon={<PlotGlyph w={plotW} h={plotH} />} label={`Parcelle ${plot.name}`}>
                  {plotW}×{plotH}
                </StartRow>
                <StartRow
                  icon={<SpriteSymbol id="c-trophy" width={28} />}
                  label="Victoires pour gagner"
                >
                  {RUN_RULES.winsToWin}
                </StartRow>

                <SectionRule>Stock de combat</SectionRule>
                <div className={styles.stock}>
                  {RESOURCES.map((r) => {
                    const amount = DEFAULT_RULES.startingStock[r] + rank(r)
                    const label = `${RESOURCE_LABELS[r]} ${amount}`
                    return (
                      <span
                        key={r}
                        role="img"
                        aria-label={label}
                        title={label}
                        className={styles.stockItem}
                      >
                        <span
                          className={styles.stockToken}
                          style={{ background: `var(--kp-color-resource-${r})` }}
                        >
                          <Icon name={r} size={18} />
                        </span>
                        <span className={styles.stockValue}>{amount}</span>
                      </span>
                    )
                  })}
                </div>

                <RibbonButton
                  icon="arrow"
                  disabled={!hydrated}
                  onClick={launch}
                  className={styles.launch}
                >
                  {confirmReplace ? 'Remplacer la run' : 'Lancer la run'}
                </RibbonButton>
                {confirmReplace && (
                  <p className={styles.alert}>
                    <Icon name="warn" size={20} />
                    <span>
                      Une run est en cours : la lancer l'abandonne. Clique encore pour confirmer.
                    </span>
                  </p>
                )}
              </>
            )}
          </Panel>
        </div>
      </div>
    </World>
  )
}

/** Titre de section du panneau : capitales, losange de laiton, filet jusqu'au bord. */
function SectionRule({ children }: { children: ReactNode }) {
  return (
    <h3 className={styles.rule}>
      <span>{children}</span>
      <span aria-hidden="true" className={styles.ruleLozenge} />
      <span aria-hidden="true" className={styles.ruleLine} />
    </h3>
  )
}

/** Ligne de départ : icône, libellé, valeur à droite. */
function StartRow({
  icon,
  label,
  children,
}: {
  icon: ReactNode
  label: string
  children: ReactNode
}) {
  return (
    <div className={styles.startRow}>
      <span className={styles.startIcon}>{icon}</span>
      <span className={styles.startLabel}>{label}</span>
      <span className={styles.startValue}>{children}</span>
    </div>
  )
}

/** Mini-grille de la parcelle de départ (cases de 8 px). */
function PlotGlyph({ w, h }: { w: number; h: number }) {
  return (
    <span
      aria-hidden="true"
      className={styles.plotGlyph}
      style={{ gridTemplateColumns: `repeat(${w}, 8px)` }}
    >
      {Array.from({ length: w * h }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: cases identiques, ordre fixe
        <span key={i} />
      ))}
    </span>
  )
}

/** Jauge de Renommée vers le coût de déblocage. */
function UnlockProgress({ value, max }: { value: number; max: number }) {
  const shown = Math.min(value, max)
  return (
    <div className={styles.progress}>
      <SpriteSymbol id="c-renown" width={28} />
      <div
        role="progressbar"
        aria-label="Renommée"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={shown}
        className={styles.progressBar}
      >
        <span style={{ width: `${(shown / max) * 100}%` }} />
      </div>
      <span className={styles.progressValue}>
        {value.toLocaleString('fr-FR')} / {max.toLocaleString('fr-FR')}
      </span>
    </div>
  )
}
