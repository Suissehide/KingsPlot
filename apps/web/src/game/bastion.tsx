'use client'

import {
  type CampChoice,
  nextBoss,
  type Opponent,
  opponentFor,
  RUN_RULES,
  type RunContext,
  type RunMode,
  type RunState,
} from '@kingsplot/engine'
import { useMemo } from 'react'
import { useT } from '@/i18n'
import { useGame } from '@/state/store'
import { Panel, PlateButton } from '@/ui/components'
import { Icon } from '@/ui/icon'
import styles from './bastion.module.css'
import { MiniKingdom } from './mini-kingdom'

const MODES: readonly RunMode[] = ['classic', 'bastion']

/** Choix du mode de jeu, avant de lancer la run. */
export function ModePicker({ mode, onMode }: { mode: RunMode; onMode: (mode: RunMode) => void }) {
  const t = useT().bastion
  return (
    <fieldset className={styles.modes}>
      <legend className={styles.legend}>{t.mode}</legend>
      {MODES.map((m) => (
        <label key={m} className={styles.mode}>
          <input type="radio" name="mode" checked={m === mode} onChange={() => onMode(m)} />
          <span>{t.modes[m].name}</span>
        </label>
      ))}
      <p className={styles.pitch}>{t.modes[mode].pitch}</p>
    </fieldset>
  )
}

/** PV du bastion, gardés d'une vague à l'autre. */
export function BastionHp({ run }: { run: RunState }) {
  const t = useT()
  if (!run.bastion) return null
  const value = Math.round(run.bastion.hp * 100)
  return (
    <span className={styles.hp} title={t.bastion.hp}>
      <Icon name="heart" size={16} />
      <span
        className={styles.bar}
        role="progressbar"
        aria-label={t.bastion.hp}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
      >
        <span style={{ width: `${value}%` }} />
      </span>
      <b>{t.preview.percent(value)}</b>
    </span>
  )
}

function Foe({ title, foe }: { title: string; foe: Opponent }) {
  const t = useT()
  return (
    <section className={styles.foe}>
      <h3>{title}</h3>
      <p>
        {foe.name} · {t.labels.factions[foe.faction]}
      </p>
      <MiniKingdom
        run={{
          plots: [],
          buildings: foe.placements.map((p) => ({
            uid: p.uid,
            buildingId: p.buildingId,
            // À cette taille, l'étiquette de niveau cacherait les bâtiments.
            level: 1,
            origin: p.origin,
            rotation: p.rotation,
          })),
        }}
        cell={14}
        label={foe.name}
      />
    </section>
  )
}

/** Au bastion, on voit la vague qui arrive et le prochain boss. */
export function WaveForecast({ run, ctx }: { run: RunState; ctx: RunContext }) {
  const t = useT().bastion
  // Les vagues ne dépendent que de la graine et du numéro de vague.
  // biome-ignore lint/correctness/useExhaustiveDependencies: voir ci-dessus
  const foes = useMemo(
    () => (run.bastion ? { wave: opponentFor(run, ctx), boss: nextBoss(run, ctx) } : null),
    [run.round, run.seed, ctx],
  )
  if (!foes) return null
  return (
    <Panel className={styles.forecast}>
      <Foe title={foes.wave.elite ? t.bossNow : t.incoming} foe={foes.wave} />
      {foes.boss && <Foe title={t.bossAt(foes.boss.round)} foe={foes.boss.opponent} />}
    </Panel>
  )
}

/** Entre deux vagues : une seule chose à faire. `onChoose` reçoit le choix. */
export function CampChoices({
  run,
  onChoose,
}: {
  run: RunState
  onChoose: (choice: CampChoice) => void
}) {
  const t = useT().bastion
  const lives = useGame((s) => s.run?.lives)
  const hp = run.bastion?.hp ?? 0
  const { repair, seals } = RUN_RULES.bastion
  const percent = (n: number) => Math.round(Math.min(1, n) * 100)
  return (
    <section className={styles.camp} aria-label={t.camp}>
      <h2>{t.camp}</h2>
      <p>
        {t.holds(percent(hp))} {lives === 1 && t.lastChance}
      </p>
      <div className={styles.choices}>
        <PlateButton
          intent="buy"
          icon="heart"
          disabled={hp >= 1}
          onClick={() => onChoose('repair')}
        >
          {t.repair(percent(hp + repair))}
        </PlateButton>
        <PlateButton icon="crown" onClick={() => onChoose('relic')}>
          {t.relic}
        </PlateButton>
        <PlateButton icon="plus" onClick={() => onChoose('seals')}>
          {t.seals(seals)}
        </PlateButton>
      </div>
    </section>
  )
}
