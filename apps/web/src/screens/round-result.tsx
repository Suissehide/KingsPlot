'use client'

import { RUN_RULES, type RunState } from '@kingsplot/engine'
import { useState } from 'react'
import { RARITY_LABELS, RELIC_SOURCE_LABELS, relicDef } from '@/game/catalog'
import { type LastCombat, useGame } from '@/state/store'
import { PlateButton, RibbonButton } from '@/ui/components'
import { RelicNiche, RewardPlate, RibbonTitle } from '@/ui/kit'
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

  const title =
    run.outcome === 'victory'
      ? 'Royaume triomphant'
      : run.outcome === 'defeat'
        ? 'Le royaume est tombé'
        : last?.draw
          ? 'Égalité'
          : last?.won
            ? 'Victoire'
            : 'Défaite'

  const next = () => {
    if (run.phase === 'reward') chooseRelic(chosen)
    if (run.phase === 'over') finishRun()
    else dismissCombat()
  }

  return (
    <div className={styles.result}>
      <RibbonTitle tone={last?.won || run.outcome === 'victory' ? 'gold' : 'dark'}>
        {title}
      </RibbonTitle>
      {last && (
        <p className={styles.subtitle}>
          Manche {last.round}
          {last.elite ? " · combat d'élite" : ''} · contre {last.opponentName}
        </p>
      )}
      <div className={styles.plates}>
        {combat && run.phase !== 'over' && (
          <RewardPlate
            symbol="c-seal"
            value={`+${combat.sealsGained} Sceaux`}
            detail="revenu de fin de manche"
          />
        )}
        <RewardPlate
          symbol="c-trophy"
          value={`${run.wins} victoire${run.wins > 1 ? 's' : ''} sur ${RUN_RULES.winsToWin}`}
        />
        <RewardPlate
          symbol="c-heart"
          value={`${run.lives} vie${run.lives > 1 ? 's' : ''} sur ${maxLives}`}
          detail={combat ? (combat.lifeLost ? 'une vie perdue' : 'aucune vie perdue') : undefined}
        />
      </div>

      {run.phase === 'reward' && (
        <section className={styles.relics} aria-label="Choix de relique">
          <h2>Choisis une relique</h2>
          <div className={styles.niches}>
            {run.relicChoices.map((id) => {
              const r = relicDef(id)
              return (
                <RelicNiche
                  key={id}
                  name={r.name}
                  category={r.category}
                  rarityLabel={RARITY_LABELS[r.rarity]}
                  source={RELIC_SOURCE_LABELS[r.source]}
                  effect={r.effectText}
                  chosen={chosen === id}
                  onClick={() => setChosen(chosen === id ? null : id)}
                />
              )
            })}
          </div>
        </section>
      )}

      <footer className={styles.footer}>
        {run.phase === 'reward' && (
          <PlateButton
            onClick={() => {
              chooseRelic(null)
              dismissCombat()
            }}
          >
            Ne rien prendre
          </PlateButton>
        )}
        <RibbonButton icon="arrow" disabled={run.phase === 'reward' && !chosen} onClick={next}>
          {run.phase === 'over' ? 'Voir le bilan' : 'Manche suivante'}
        </RibbonButton>
      </footer>
    </div>
  )
}
