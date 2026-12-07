'use client'

import {
  eventChoiceBlocked,
  eventChoiceNeedsTarget,
  levelUpCandidates,
  type RunState,
} from '@kingsplot/engine'
import { useState } from 'react'
import { relicDef } from '@/game/catalog'
import { useContent, useT } from '@/i18n'
import { ctxOf, useGame } from '@/state/store'
import { Panel, PlateButton, RibbonButton } from '@/ui/components'
import { RelicNiche, RibbonTitle } from '@/ui/kit'
import styles from './event.module.css'
import result from './round-result.module.css'

/**
 * Événement aléatoire au début de la boutique (G-18) : la situation et ses 2 ou 3 choix. Un
 * choix impossible (Sceaux, dernière vie, rien à céder) reste visible, grisé, avec sa raison.
 * Après une relique d'événement, le choix de la relique s'affiche ici aussi.
 */
export function EventScreen({ run }: { run: RunState }) {
  if (run.phase === 'reward') return <EventRelic run={run} />
  return <EventChoices run={run} />
}

function EventChoices({ run }: { run: RunState }) {
  const meta = useGame((s) => s.meta)
  const resolve = useGame((s) => s.resolveEvent)
  const [picking, setPicking] = useState<number | null>(null)
  const t = useT()
  const content = useContent()
  const ctx = ctxOf(meta)
  const event = run.event ? ctx.catalog.events?.find((e) => e.id === run.event) : undefined
  if (!event) return null

  const choose = (index: number) => {
    if (eventChoiceNeedsTarget(run, ctx, index)) setPicking(index)
    else resolve(index)
  }

  return (
    <div className={result.result}>
      <RibbonTitle>{content.name(event.id)}</RibbonTitle>
      <p className={result.subtitle}>{t.event.round(run.round)}</p>
      <Panel className={styles.panel} title={t.event.title}>
        <p className={styles.situation}>{event.situation}</p>
        {picking === null ? (
          <ul className={styles.choices} aria-label={t.event.choices}>
            {event.choices.map((c, i) => {
              const blocked = eventChoiceBlocked(run, ctx, i)
              return (
                // biome-ignore lint/suspicious/noArrayIndexKey: les choix d'un événement sont fixes
                <li key={i}>
                  <PlateButton
                    intent={c.effects.length === 0 ? 'neutral' : 'primary'}
                    disabled={blocked !== null}
                    onClick={() => choose(i)}
                    className={styles.choice}
                  >
                    {c.label}
                  </PlateButton>
                  {blocked && <small className={styles.reason}>{t.errors[blocked]}</small>}
                </li>
              )
            })}
          </ul>
        ) : (
          <>
            <p className={styles.situation}>
              <strong>{t.event.pickTarget}</strong>
            </p>
            <ul className={styles.choices}>
              {levelUpCandidates(run, ctx).map((b) => (
                <li key={b.uid}>
                  <PlateButton className={styles.choice} onClick={() => resolve(picking, b.uid)}>
                    {content.name(b.buildingId)} · {t.event.level(b.level)} → {b.level + 1}
                  </PlateButton>
                </li>
              ))}
            </ul>
            <PlateButton small icon="back" onClick={() => setPicking(null)}>
              {t.event.back}
            </PlateButton>
          </>
        )}
      </Panel>
    </div>
  )
}

function EventRelic({ run }: { run: RunState }) {
  const chooseRelic = useGame((s) => s.chooseRelic)
  const [chosen, setChosen] = useState<string | null>(null)
  const t = useT()
  const content = useContent()
  return (
    <div className={result.result}>
      <RibbonTitle>{t.event.relicTitle}</RibbonTitle>
      <section className={result.relics} aria-label={t.roundResult.relicChoice}>
        <div className={result.niches}>
          {run.relicChoices.map((id) => {
            const r = relicDef(id)
            return (
              <RelicNiche
                key={id}
                name={content.name(r.id)}
                assetName={r.name}
                category={r.category}
                rarityLabel={t.labels.rarities[r.rarity]}
                source={t.labels.relicSources[r.source]}
                effect={content.effect(r.id)}
                chosen={chosen === id}
                onClick={() => setChosen(chosen === id ? null : id)}
              />
            )
          })}
        </div>
      </section>
      <footer className={result.footer}>
        <PlateButton onClick={() => chooseRelic(null)}>{t.roundResult.skip}</PlateButton>
        <RibbonButton icon="arrow" disabled={!chosen} onClick={() => chooseRelic(chosen)}>
          {t.event.continue}
        </RibbonButton>
      </footer>
    </div>
  )
}
