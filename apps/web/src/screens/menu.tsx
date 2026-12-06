'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { MiniKingdom } from '@/game/mini-kingdom'
import { useT } from '@/i18n'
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
  const t = useT()
  const m = t.menu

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
          <p className={styles.tagline}>{m.tagline}</p>
          <nav className={styles.nav} aria-label={m.mainMenu}>
            <RibbonButton icon="hammer" onClick={() => router.push('/run/new')}>
              {m.newRun}
            </RibbonButton>
            <PlateButton
              icon="play"
              disabled={!hydrated || !run}
              onClick={() => router.push('/run')}
            >
              {m.continue}
            </PlateButton>
            <PlateButton icon="crown" onClick={() => router.push('/kingdom')}>
              {m.kingdom}
            </PlateButton>
            <PlateButton icon="book" onClick={() => router.push('/kingdom?tab=codex')}>
              {m.codex}
            </PlateButton>
            <PlateButton icon="gear" onClick={() => router.push('/options')}>
              {m.options}
            </PlateButton>
          </nav>
          {run && <p className={styles.status}>{m.status(run.round, run.wins, run.lives)}</p>}
        </section>
        <section className={styles.decor} aria-label={m.lastKingdom}>
          <div className={styles.tilt}>
            <MiniKingdom
              run={decor ?? { plots: [], buildings: [] }}
              cell={44}
              label={decor ? m.yourLastKingdom : m.emptyDomain}
            />
          </div>
          {!decor && <p className={styles.empty}>{m.firstKingdom}</p>}
        </section>
      </div>
      <footer className={styles.footer}>
        <Link href="/sandbox">{m.sandbox}</Link>
        <Link href="/design-system">{m.designSystem}</Link>
      </footer>
    </World>
  )
}
