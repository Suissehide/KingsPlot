'use client'

import {
  DEFAULT_RULES,
  META_RULES,
  PLAYABLE_FACTIONS,
  type PlayableFaction,
  RUN_RULES,
} from '@kingsplot/engine'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { FACTION_LABELS, FACTION_PITCH, RESOURCE_LABELS } from '@/game/catalog'
import { useGame } from '@/state/store'
import { useHydrated } from '@/state/use-hydrated'
import { ResourceCounter, RibbonButton } from '@/ui/components'
import { Icon, SpriteSymbol } from '@/ui/icon'
import { cx, ScreenBar } from '@/ui/kit'
import { World } from '@/ui/world'
import styles from './choose-kingdom.module.css'
import common from './screens.module.css'

/** Choix du royaume de départ (maquette choix-royaume.html). */
export function ChooseKingdomScreen() {
  const hydrated = useHydrated()
  const router = useRouter()
  const meta = useGame((s) => s.meta)
  const run = useGame((s) => s.run)
  const newRun = useGame((s) => s.newRun)
  const buyFaction = useGame((s) => s.buyFaction)
  const notice = useGame((s) => s.notice)
  const [chosen, setChosen] = useState<PlayableFaction>('crown')
  const [confirmReplace, setConfirmReplace] = useState(false)

  const unlocked = (f: PlayableFaction) => meta.unlockedFactions.includes(f)
  const bonus = (id: string) => meta.bonuses[id] ?? 0
  const seals = RUN_RULES.startingSeals + bonus('seals')
  const lives = RUN_RULES.lives + bonus('lives')

  const launch = () => {
    if (run && !confirmReplace) {
      setConfirmReplace(true)
      return
    }
    newRun(chosen)
    router.push('/run')
  }

  return (
    <World scene="clearing">
      <ScreenBar back="/" title="Choisis ton royaume" renown={meta.renown} />
      <div className={common.page}>
        <ul className={styles.banners}>
          {PLAYABLE_FACTIONS.map((f) => {
            const open = unlocked(f)
            const selected = open && f === chosen
            return (
              <li key={f}>
                <button
                  type="button"
                  aria-pressed={selected}
                  className={cx(styles.banner, selected && styles.selected, !open && styles.locked)}
                  style={{ background: open ? `var(--kp-color-faction-${f})` : undefined }}
                  onClick={() => {
                    if (open) setChosen(f)
                    else buyFaction(f)
                  }}
                >
                  {selected && (
                    <span className={styles.check}>
                      <Icon name="check" size={20} label="Choisi" />
                    </span>
                  )}
                  {open ? (
                    <SpriteSymbol id={`banner-${f}`} width={96} />
                  ) : (
                    <span className={styles.lock}>
                      <Icon name="lock" size={40} />
                      <span className={styles.cost}>
                        <SpriteSymbol id="c-renown" width={18} label="Renommée" />
                        {META_RULES.factionCost}
                      </span>
                    </span>
                  )}
                  <span className={styles.name}>{FACTION_LABELS[f]}</span>
                </button>
                <p className={styles.pitch}>
                  {FACTION_PITCH[f]}
                  {!open && (
                    <small>
                      {' '}
                      Débloquer : {META_RULES.factionCost} Renommée
                      {meta.renown < META_RULES.factionCost ? ' (pas encore assez)' : ''}.
                    </small>
                  )}
                </p>
              </li>
            )
          })}
        </ul>

        <footer className={styles.footer}>
          <ul className={styles.conditions} aria-label="Conditions de départ">
            <li>
              <SpriteSymbol id="c-seal" width={22} /> {seals} Sceaux
            </li>
            <li>
              <SpriteSymbol id="c-heart" width={22} /> {lives} vies
            </li>
            <li>
              <SpriteSymbol id="c-trophy" width={22} /> {RUN_RULES.winsToWin} victoires pour gagner
            </li>
            <li className={styles.stock}>
              Stock de départ
              {(['food', 'gold', 'wood', 'stone'] as const).map((r) => (
                <ResourceCounter
                  key={r}
                  resource={r}
                  amount={DEFAULT_RULES.startingStock[r] + bonus(r) * META_RULES.bonuses[r].perRank}
                  label={RESOURCE_LABELS[r]}
                />
              ))}
            </li>
          </ul>
          <RibbonButton icon="arrow" disabled={!hydrated} onClick={launch}>
            {confirmReplace ? 'Remplacer la run en cours' : 'Lancer la run'}
          </RibbonButton>
        </footer>
        {confirmReplace && (
          <p className={styles.warning} role="alert">
            Une run est en cours : la lancer l'abandonne. Clique encore pour confirmer.
          </p>
        )}
      </div>
      {notice && (
        <p className={common.notice} role="alert">
          {notice}
        </p>
      )}
    </World>
  )
}
