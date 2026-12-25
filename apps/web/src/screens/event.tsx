'use client'

import {
  eventChoiceBlocked,
  eventChoiceNeedsTarget,
  levelUpCandidates,
  RUN_RULES,
  type RunState,
} from '@kingsplot/engine'
import { useEffect, useState } from 'react'
import { relicDef } from '@/game/catalog'
import { EventChoiceCard } from '@/game/event-choice'
import { choiceTerms } from '@/game/event-terms'
import { useContent, useT } from '@/i18n'
import { sfx } from '@/lib/sfx'
import { ctxOf, useGame } from '@/state/store'
import { Panel, PlateButton, RibbonButton, SealCoin } from '@/ui/components'
import { SpriteSymbol } from '@/ui/icon'
import { RelicNiche, RibbonTitle } from '@/ui/kit'
import styles from './event.module.css'
import result from './round-result.module.css'

/**
 * Événement aléatoire au début de la boutique (G-18) : la situation et ses 2 ou 3 propositions.
 * Chaque proposition dit ce que tu paies, reçois ou risques (`EventChoiceCard`) ; on en
 * sélectionne une puis on valide. Une proposition impossible (Sceaux, dernière vie, rien à
 * céder) reste visible, grisée, avec sa raison.
 * Après une relique d'événement, le choix de la relique s'affiche ici aussi.
 */
export function EventScreen({ run }: { run: RunState }) {
  if (run.phase === 'reward') return <EventRelic run={run} />
  return <EventChoices run={run} />
}

function EventChoices({ run }: { run: RunState }) {
  const meta = useGame((s) => s.meta)
  const resolve = useGame((s) => s.resolveEvent)
  const [selected, setSelected] = useState<number | null>(null)
  const [picking, setPicking] = useState<number | null>(null)
  const t = useT()
  const content = useContent()
  const ctx = ctxOf(meta)
  useEffect(() => sfx.play('event'), [])
  const event = run.event ? ctx.catalog.events?.find((e) => e.id === run.event) : undefined
  if (!event) return null
  const maxLives = (ctx.rules ?? RUN_RULES).lives

  const confirm = () => {
    if (selected === null) return
    if (eventChoiceNeedsTarget(run, ctx, selected)) setPicking(selected)
    else resolve(selected)
  }

  return (
    <div className={styles.event}>
      <RibbonTitle>{content.name(event.id)}</RibbonTitle>
      <div className={styles.status}>
        <span>{t.event.round(run.round)}</span>
        <span className={styles.purse}>
          <SealCoin value={run.seals} size={34} />
          <span
            className={styles.hearts}
            role="img"
            aria-label={t.roundResult.lives(run.lives, maxLives)}
          >
            {Array.from({ length: maxLives }, (_, i) => (
              <SpriteSymbol
                // biome-ignore lint/suspicious/noArrayIndexKey: cœurs fixes
                key={i}
                id={i < run.lives ? 'c-heart' : 'c-heart-empty'}
                width={22}
              />
            ))}
          </span>
        </span>
      </div>
      <Panel className={styles.panel}>
        <p className={styles.situation}>{event.situation}</p>
        {picking === null ? (
          <fieldset className={styles.choices}>
            <legend className={styles.srOnly}>{t.event.choices}</legend>
            {event.choices.map((c, i) => {
              const blocked = eventChoiceBlocked(run, ctx, i)
              return (
                <EventChoiceCard
                  // biome-ignore lint/suspicious/noArrayIndexKey: les choix d'un événement sont fixes
                  key={i}
                  name={`event-${event.id}`}
                  terms={choiceTerms(c, { run, ctx, t, name: content.name })}
                  blockedReason={blocked ? t.errors[blocked] : null}
                  selected={selected === i}
                  onSelect={() => setSelected(i)}
                />
              )
            })}
          </fieldset>
        ) : (
          <div className={styles.target}>
            <p className={styles.targetQuestion}>{t.event.pickTarget}</p>
            <ul className={styles.targets}>
              {levelUpCandidates(run, ctx).map((b) => (
                <li key={b.uid}>
                  <PlateButton
                    className={styles.targetButton}
                    onClick={() => resolve(picking, b.uid)}
                  >
                    {content.name(b.buildingId)} · {t.event.level(b.level)} → {b.level + 1}
                  </PlateButton>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>
      <footer className={styles.footer}>
        {picking === null ? (
          <RibbonButton icon="check" disabled={selected === null} onClick={confirm}>
            {t.event.confirm}
          </RibbonButton>
        ) : (
          <PlateButton icon="back" onClick={() => setPicking(null)}>
            {t.event.back}
          </PlateButton>
        )}
      </footer>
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
      <footer className={result.footer}>
        <PlateButton onClick={() => chooseRelic(null)}>{t.roundResult.skip}</PlateButton>
        <RibbonButton icon="arrow" disabled={!chosen} onClick={() => chooseRelic(chosen)}>
          {t.event.continue}
        </RibbonButton>
      </footer>
    </div>
  )
}
