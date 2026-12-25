'use client'

import { useState } from 'react'
import { EventChoiceCard } from '@/game/event-choice'
import type { ChoiceTerms } from '@/game/event-terms'
import { sfx } from '@/lib/sfx'
import { CUES } from '@/lib/sounds'
import {
  ArmorShield,
  CombatClock,
  HpBar,
  HudCounter,
  KingdomStandard,
  Panel,
  PlateButton,
  ResourceCounter,
  RibbonButton,
  RoundButton,
  Segmented,
  StatusPennant,
} from '@/ui/components'
import { Icon } from '@/ui/icon'
import { ScreenBar } from '@/ui/kit'
import styles from './showcase.module.css'

/** Termes d'exemple pour la proposition d'événement (DESIGN.md §4.2). */
const EVENT_TERMS: ChoiceTerms[] = [
  {
    label: 'Acheter une babiole',
    sections: [
      { tone: 'cost', label: 'Tu paies', lines: [{ icon: { kind: 'seal' }, text: '3 Sceaux' }] },
      {
        tone: 'gain',
        label: 'Tu reçois',
        lines: [
          {
            icon: { kind: 'icon', name: 'hammer' },
            text: 'Un bâtiment rare au hasard',
            detail: 'Placé dans ta réserve',
          },
        ],
      },
    ],
    gamble: null,
  },
  {
    label: 'Les fouiller',
    sections: [],
    gamble: {
      label: 'Une chance sur deux',
      p: 0.5,
      success: [{ icon: { kind: 'icon', name: 'relic' }, text: 'Une relique à choisir parmi 3' }],
      failure: [{ icon: { kind: 'life' }, text: '−1 vie' }],
    },
  },
  {
    label: 'Laisser passer',
    sections: [
      {
        tone: 'cost',
        label: 'Tu paies',
        lines: [
          {
            icon: { kind: 'status', id: 'plague' },
            text: 'Peste 4 sur ton royaume',
            detail: 'Moins de soins reçus',
            when: 'Au prochain combat',
          },
        ],
      },
    ],
    gamble: null,
  },
  { label: 'Passer son chemin', sections: [], gamble: null },
]

const ICONS = ['food', 'gold', 'wood', 'stone', 'sword', 'clock', 'aim', 'crit', 'pin', 'rotate']

/** Planche des composants d'interface, à comparer avec design/ui/reference/ds-composants-ui.html. */
export function Showcase() {
  const [speed, setSpeed] = useState(1)
  const [seconds, setSeconds] = useState(18)
  const [choice, setChoice] = useState(0)
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>Composants d'interface</h1>

      <Section title="Barre d'écran : Retour, titre, Renommée">
        <div style={{ width: '100%' }}>
          <ScreenBar back="/design-system" title="Titre de l'écran" renown={1250} />
        </div>
      </Section>

      <Section title="Boutons">
        <RibbonButton icon="sword">Combattre</RibbonButton>
        <PlateButton intent="buy" cost={3}>
          Acheter
        </PlateButton>
        <PlateButton intent="reroll" icon="reroll" cost={1}>
          Nouvelle caravane
        </PlateButton>
        <PlateButton icon="gear">Options</PlateButton>
        <PlateButton intent="danger" icon="close">
          Abandonner
        </PlateButton>
        <PlateButton disabled>Indisponible</PlateButton>
      </Section>

      <Section title="Petits contrôles">
        <RoundButton icon="pause" label="Pause" />
        <RoundButton icon="gear" label="Options" />
        {[1, 2, 4].map((s) => (
          <RoundButton
            key={s}
            label={`Vitesse ×${s}`}
            active={s === speed}
            onClick={() => setSpeed(s)}
          >
            ×{s}
          </RoundButton>
        ))}
      </Section>

      <Section title="HUD">
        <HudCounter symbol="c-heart" value={4} label="Vies" />
        <HudCounter symbol="c-trophy" value="3 / 10" label="Victoires" />
        <HudCounter symbol="c-seal" value={9} label="Sceaux" />
        <HudCounter symbol="c-renown" value="1 240" label="Renommée" />
        <ResourceCounter resource="food" amount={9} label="Nourriture" />
        <ResourceCounter resource="wood" amount={0} label="Bois" />
        <HpBar hp={72} maxHp={100} />
        <ArmorShield value={6} />
        <StatusPennant status="burn" charges={3} label="Brûlure" />
        <StatusPennant status="siege" charges={1} label="Siège" />
      </Section>

      <Section title="Étendard et temps">
        <KingdomStandard faction="crown" name="Val-Doré" hp={72} maxHp={100} armor={4}>
          <StatusPennant status="morale" charges={2} label="Moral" />
        </KingdomStandard>
        <div className={styles.column}>
          <CombatClock seconds={seconds} end={60} />
          <input
            type="range"
            aria-label="Temps"
            min={0}
            max={60}
            value={seconds}
            onChange={(e) => setSeconds(Number(e.target.value))}
          />
        </div>
      </Section>

      <Section title="Panneau">
        <Panel title="Jeu" className={styles.panel}>
          <div className={styles.row}>
            <span>Vitesse de combat</span>
            <Segmented
              label="Vitesse de combat"
              options={[
                { value: 1, label: '×1' },
                { value: 2, label: '×2' },
                { value: 4, label: '×4' },
              ]}
              value={speed}
              onChange={setSpeed}
            />
          </div>
        </Panel>
      </Section>

      <Section title="Propositions d'événement : normale, choisie, impossible">
        <div className={styles.eventChoices}>
          {EVENT_TERMS.map((terms, i) => (
            <EventChoiceCard
              key={terms.label}
              name="showcase-event"
              terms={terms}
              selected={choice === i}
              blockedReason={i === 2 ? 'Pas assez de Sceaux.' : null}
              onSelect={() => setChoice(i)}
            />
          ))}
        </div>
      </Section>

      <Section title="Bruitages (cliquer pour écouter)">
        {CUES.map((cue) => (
          <PlateButton key={cue} small onClick={() => sfx.play(cue)}>
            {cue}
          </PlateButton>
        ))}
      </Section>

      <Section title="Icônes provisoires">
        {ICONS.map((name) => (
          <span key={name} className={styles.icon}>
            <Icon name={name} label={name} />
            <small>{name}</small>
          </span>
        ))}
      </Section>
    </main>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={styles.section}>
      <h2>{title}</h2>
      <div className={styles.items}>{children}</div>
    </section>
  )
}
