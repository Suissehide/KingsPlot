'use client'

import { RUN_RULES, type RunState } from '@kingsplot/engine'
import { useState } from 'react'
import { relicDef } from '@/game/catalog'
import { useContent, useT } from '@/i18n'
import { type LastCombat, useGame } from '@/state/store'
import { PlateButton, RibbonButton } from '@/ui/components'
import { cx, RelicNiche, RewardPlate, RibbonTitle } from '@/ui/kit'
import { passStandard, useStandardRouter } from '@/ui/standard-pass'
import styles from './round-result.module.css'

/**
 * Résultat d'une manche (maquette victoire-reliques.html) : titre, gains, et le choix d'une
 * relique après une victoire d'élite. `combat` manque si la page a été rechargée entre-temps.
 */
export function RoundResult({ run, combat }: { run: RunState; combat: LastCombat | null }) {
  const meta = useGame((s) => s.meta)
  const { chooseRelic, dismissCombat, finishRun } = useGame.getState()
  const [chosen, setChosen] = useState<string | null>(null)
  const maxLives = RUN_RULES.lives + (meta.bonuses.lives ?? 0)
  const last = run.history[run.history.length - 1]
  const t = useT()
  const go = useStandardRouter()
  const r_ = t.roundResult
  const content = useContent()

  const title =
    run.outcome === 'victory'
      ? r_.triumph
      : run.outcome === 'defeat'
        ? r_.fallen
        : last?.draw
          ? r_.draw
          : last?.won
            ? r_.victory
            : r_.defeat

  // La manche suivante sous l'étendard ; après la dernière, le bilan de la run
  const nextRoundTitle = t.run.round(run.phase === 'reward' ? run.round + 1 : run.round)
  const next = () => {
    if (run.phase === 'over') {
      void go('/run/end', { before: finishRun, replace: true, back: false })
      return
    }
    void passStandard(
      () => {
        if (run.phase === 'reward') chooseRelic(chosen)
        dismissCombat()
      },
      { title: nextRoundTitle },
    )
  }

  return (
    <div className={styles.result}>
      <RibbonTitle tone={last?.won || run.outcome === 'victory' ? 'gold' : 'dark'}>
        {title}
      </RibbonTitle>
      {last && (
        <p className={styles.subtitle}>{r_.subtitle(last.round, last.elite, last.opponentName)}</p>
      )}
      <div className={styles.plates}>
        {combat && run.phase !== 'over' && (
          <RewardPlate symbol="c-seal" value={r_.seals(combat.sealsGained)} detail={r_.income} />
        )}
        <RewardPlate symbol="c-trophy" value={r_.wins(run.wins, RUN_RULES.winsToWin)} />
        <RewardPlate
          symbol="c-heart"
          value={r_.lives(run.lives, maxLives)}
          detail={combat ? (combat.lifeLost ? r_.lifeLost : r_.noLifeLost) : undefined}
        />
      </div>

      {run.phase === 'reward' && (
        <section className={styles.relics} aria-label={r_.relicChoice}>
          <h2>{r_.chooseRelic}</h2>
          <div className={cx(styles.niches, chosen && styles.picking)}>
            {run.relicChoices.map((id) => {
              const r = relicDef(id)
              return (
                <RelicNiche
                  key={id}
                  name={content.name(r.id)}
                  assetName={r.name}
                  category={r.category}
                  rarity={r.rarity}
                  source={t.labels.relicSources[r.source]}
                  effect={content.effect(r.id)}
                  chosen={chosen === id}
                  onClick={() => setChosen(chosen === id ? null : id)}
                />
              )
            })}
          </div>
        </section>
      )}

      {run.relics.length > 0 && (
        <section className={styles.owned} aria-label={r_.ownedRelics}>
          <h3>{r_.ownedRelics}</h3>
          <ul>
            {run.relics.map((id) => {
              const r = relicDef(id)
              return (
                <li key={id}>
                  <RelicNiche
                    mini
                    name={content.name(r.id)}
                    assetName={r.name}
                    category={r.category}
                    rarity={r.rarity}
                    effect={content.effect(r.id)}
                  />
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <footer className={styles.footer}>
        {run.phase === 'reward' && (
          <PlateButton
            onClick={() =>
              void passStandard(
                () => {
                  chooseRelic(null)
                  dismissCombat()
                },
                { title: nextRoundTitle },
              )
            }
          >
            {r_.skip}
          </PlateButton>
        )}
        <RibbonButton icon="arrow" disabled={run.phase === 'reward' && !chosen} onClick={next}>
          {run.phase === 'over' ? r_.summary : r_.next}
        </RibbonButton>
      </footer>
    </div>
  )
}
