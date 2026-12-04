'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { MiniKingdom } from '@/game/mini-kingdom'
import { useGame } from '@/state/store'
import { useHydrated } from '@/state/use-hydrated'
import { PlateButton, RibbonButton } from '@/ui/components'
import { SpriteSymbol } from '@/ui/icon'
import { RenownCounter } from '@/ui/kit'
import { World } from '@/ui/world'
import styles from './menu.module.css'

/** Menu principal (maquette menu.html). */
export function MenuScreen() {
  const hydrated = useHydrated()
  const router = useRouter()
  const run = useGame((s) => s.run)
  const meta = useGame((s) => s.meta)
  const summary = useGame((s) => s.summary)
  const decor = run ?? summary?.run

  return (
    <World scene="meadow" className={styles.screen}>
      <div className={styles.top}>
        <RenownCounter value={meta.renown} />
      </div>
      <div className={styles.layout}>
        <section className={styles.left}>
          <div className={styles.logo}>
            <SpriteSymbol id="crest" width={64} />
            <h1>KingsPlot</h1>
          </div>
          <p className={styles.tagline}>Bâtis ton royaume case par case. Il se bat tout seul.</p>
          <nav className={styles.nav} aria-label="Menu principal">
            <RibbonButton icon="hammer" onClick={() => router.push('/run/new')}>
              Nouvelle run
            </RibbonButton>
            <PlateButton
              icon="play"
              disabled={!hydrated || !run}
              onClick={() => router.push('/run')}
            >
              Continuer
            </PlateButton>
            <PlateButton icon="crown" onClick={() => router.push('/kingdom')}>
              Royaume
            </PlateButton>
            <PlateButton icon="book" onClick={() => router.push('/kingdom?tab=codex')}>
              Codex
            </PlateButton>
            <PlateButton icon="gear" onClick={() => router.push('/options')}>
              Options
            </PlateButton>
          </nav>
          {run && (
            <p className={styles.status}>
              Manche {run.round} en cours · {run.wins} victoire{run.wins > 1 ? 's' : ''} ·{' '}
              {run.lives} vie{run.lives > 1 ? 's' : ''}
            </p>
          )}
        </section>
        <section className={styles.decor} aria-label="Dernier royaume">
          <div className={styles.tilt}>
            <MiniKingdom
              run={decor ?? { plots: [], buildings: [] }}
              cell={44}
              label={decor ? 'Ton dernier royaume' : 'Un domaine vide'}
            />
          </div>
          {!decor && <p className={styles.empty}>Ton premier royaume t'attend.</p>}
        </section>
      </div>
      <footer className={styles.footer}>
        <Link href="/sandbox">Bac à sable de combat</Link>
        <Link href="/design-system">Composants d'interface</Link>
      </footer>
    </World>
  )
}
