'use client'

import { footprint, RUN_RULES, type RunState } from '@kingsplot/engine'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { FACTION_LABELS, plotColor, plotDef, plotTerrain } from '@/game/catalog'
import { CombatView } from '@/game/combat-view'
import { useGame } from '@/state/store'
import { useHydrated } from '@/state/use-hydrated'
import { PlateButton } from '@/ui/components'
import { SpriteSymbol } from '@/ui/icon'
import { World } from '@/ui/world'
import { RoundResult } from './round-result'
import styles from './run.module.css'
import common from './screens.module.css'
import { ShopScreen } from './shop'

/** La run en cours : construction, combat, résultat de manche, pause. */
export function RunScreen() {
  const hydrated = useHydrated()
  const router = useRouter()
  const run = useGame((s) => s.run)
  const summary = useGame((s) => s.summary)
  const lastCombat = useGame((s) => s.lastCombat)
  const options = useGame((s) => s.options)
  const setOptions = useGame((s) => s.setOptions)
  const finishRun = useGame((s) => s.finishRun)
  const [paused, setPaused] = useState(false)
  const [combatDone, setCombatDone] = useState(false)

  useEffect(() => {
    if (!hydrated || run) return
    router.replace(summary ? '/run/end' : '/run/new')
  }, [hydrated, run, summary, router])

  // Run finie sans combat à montrer (page rechargée) : on passe au bilan
  useEffect(() => {
    if (run?.phase === 'over' && !lastCombat) finishRun()
  }, [run?.phase, lastCombat, finishRun])

  // Nouveau combat : on repart de la lecture
  useEffect(() => {
    if (lastCombat) setCombatDone(false)
  }, [lastCombat])

  const onFinished = useCallback(() => setCombatDone(true), [])
  const pause = useCallback(() => setPaused(true), [])

  if (!hydrated || !run) {
    return (
      <World scene="clearing">
        <p className={common.loading}>Chargement…</p>
      </World>
    )
  }

  let content: React.ReactNode
  if (lastCombat) {
    content = (
      <>
        <CombatView
          result={lastCombat.result}
          sides={{
            A: {
              name: 'Ton royaume',
              faction: run.faction,
              placements: lastCombat.buildings,
              ground: plotGround(run.plots),
            },
            B: {
              name: lastCombat.opponent.name,
              faction: lastCombat.opponent.faction,
              placements: lastCombat.opponent.placements,
            },
          }}
          speed={options.combatSpeed}
          onSpeed={(combatSpeed) => setOptions({ combatSpeed })}
          damageNumbers={options.damageNumbers && !options.reducedMotion}
          paused={paused}
          onFinished={onFinished}
          aside={
            <PlateButton icon="pause" onClick={pause}>
              Pause
            </PlateButton>
          }
        />
        {combatDone && (
          <div className={styles.overlay}>
            <RoundResult run={run} combat={lastCombat} />
          </div>
        )}
      </>
    )
  } else if (run.phase === 'reward') {
    content = (
      <World scene="dusk">
        <RoundResult run={run} combat={null} />
      </World>
    )
  } else if (run.phase === 'over') {
    content = (
      <World scene="clearing">
        <p className={common.loading}>Fin de la run…</p>
      </World>
    )
  } else {
    content = <ShopScreen run={run} onPause={pause} />
  }

  return (
    <>
      {content}
      {paused && <PauseMenu onResume={() => setPaused(false)} />}
      <Notice />
    </>
  )
}

function Notice() {
  const notice = useGame((s) => s.notice)
  const clearNotice = useGame((s) => s.clearNotice)
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(clearNotice, 2600)
    return () => clearTimeout(id)
  }, [notice, clearNotice])
  return notice ? (
    <p className={common.notice} role="alert">
      {notice}
    </p>
  ) : null
}

/** Menu pause (maquette pause.html). Abandonner demande une confirmation. */
function PauseMenu({ onResume }: { onResume: () => void }) {
  const run = useGame((s) => s.run)
  const meta = useGame((s) => s.meta)
  const abandon = useGame((s) => s.abandon)
  const router = useRouter()
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation()
        onResume()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onResume])

  if (!run) return null
  const maxLives = RUN_RULES.lives + (meta.bonuses.lives ?? 0)
  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <section className={styles.pause}>
        <h1 id="pause-title">Pause</h1>
        <p className={styles.pauseInfo}>
          {FACTION_LABELS[run.faction]} · Manche {run.round} ·{' '}
          <SpriteSymbol id="c-trophy" width={16} /> {run.wins}/{RUN_RULES.winsToWin} ·{' '}
          <SpriteSymbol id="c-heart" width={16} /> {run.lives}/{maxLives}
        </p>
        <PlateButton intent="buy" icon="play" onClick={onResume}>
          Reprendre
        </PlateButton>
        <PlateButton icon="book" onClick={() => router.push('/kingdom?tab=codex')}>
          Codex
        </PlateButton>
        <PlateButton icon="gear" onClick={() => router.push('/options')}>
          Options
        </PlateButton>
        <PlateButton icon="back" onClick={() => router.push('/')}>
          Quitter vers le menu
        </PlateButton>
        <PlateButton
          intent="danger"
          icon="close"
          onClick={() => {
            if (confirm) abandon()
            else setConfirm(true)
          }}
        >
          {confirm ? 'Confirmer l’abandon' : 'Abandonner la run'}
        </PlateButton>
        <small className={styles.pauseNote}>
          {confirm
            ? 'La run sera perdue ; tu gardes la Renommée de tes victoires.'
            : 'La run est sauvegardée à chaque action.'}
        </small>
      </section>
    </div>
  )
}

/** Sol de chaque case du domaine (« x,y ») d'après les parcelles posées. */
function plotGround(plots: RunState['plots']) {
  const map = new Map<string, { terrain: string; color: string }>()
  for (const p of plots) {
    const ground = { terrain: plotTerrain(p.plotId), color: plotColor(p.plotId) }
    for (const c of footprint(plotDef(p.plotId).shape, p.origin, p.rotation)) {
      map.set(`${c.x},${c.y}`, ground)
    }
  }
  return map
}
