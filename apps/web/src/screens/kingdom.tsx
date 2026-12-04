'use client'

import { type Building, buildings, relics } from '@kingsplot/data'
import {
  BONUS_IDS,
  type BonusId,
  bonusCost,
  DEFAULT_RULES,
  isUnlocked,
  META_RULES,
  relicSupported,
  unlockCost,
} from '@kingsplot/engine'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { BuildingModel } from '@/game/building-model'
import { BuildingPreview } from '@/game/building-preview'
import { ShapeLoad } from '@/game/caravan'
import {
  FACTION_LABELS,
  RARITY_LABELS,
  RELIC_SOURCE_LABELS,
  RESOURCE_LABELS,
  TRIGGER_LABELS,
} from '@/game/catalog'
import { STATUS_LABELS } from '@/game/labels'
import { useGame } from '@/state/store'
import { useHydrated } from '@/state/use-hydrated'
import { Panel, PlateButton, Segmented, STATUS_ICONS } from '@/ui/components'
import { Icon, SpriteSymbol } from '@/ui/icon'
import { CollectionToken, RelicNiche, ScreenBar, Tabs } from '@/ui/kit'
import { World } from '@/ui/world'
import styles from './kingdom.module.css'
import common from './screens.module.css'

type Tab = 'collection' | 'bonus' | 'codex'
const TABS = [
  { value: 'collection', label: 'Collection' },
  { value: 'bonus', label: 'Bonus permanents' },
  { value: 'codex', label: 'Codex' },
] as const

/** Méta-progression : collection, bonus permanents et codex (maquettes royaume-*.html, codex.html). */
export function KingdomScreen() {
  const hydrated = useHydrated()
  const router = useRouter()
  const params = useSearchParams()
  const meta = useGame((s) => s.meta)
  const notice = useGame((s) => s.notice)
  const initial = params.get('tab')
  const [tab, setTab] = useState<Tab>(
    initial === 'bonus' || initial === 'codex' ? initial : 'collection',
  )

  const change = (t: Tab) => {
    setTab(t)
    router.replace(t === 'collection' ? '/kingdom' : `/kingdom?tab=${t}`, { scroll: false })
  }

  return (
    <World scene="clearing">
      <ScreenBar back="/" backLabel="Menu" title="Mon royaume" renown={meta.renown} />
      <div className={common.page}>
        <Tabs tabs={TABS} value={tab} onChange={change} label="Sections du royaume" />
        <div className={styles.sheet}>
          {!hydrated ? (
            <p className={common.muted}>Chargement…</p>
          ) : tab === 'collection' ? (
            <Collection />
          ) : tab === 'bonus' ? (
            <Bonuses />
          ) : (
            <Codex />
          )}
        </div>
      </div>
      {notice && (
        <p className={common.notice} role="alert">
          {notice}
        </p>
      )}
    </World>
  )
}

type FactionFilter = 'all' | Building['faction']
const FILTERS = [
  { value: 'all', label: 'Toutes' },
  ...(['neutral', 'crown', 'dwarves', 'elves', 'necropolis'] as const).map((f) => ({
    value: f,
    label: FACTION_LABELS[f],
  })),
] as const

function Collection() {
  const meta = useGame((s) => s.meta)
  const buyUnlock = useGame((s) => s.buyUnlock)
  const upgradeLevel = useGame((s) => s.upgradeLevel)
  const [filter, setFilter] = useState<FactionFilter>('all')
  const [selectedId, setSelectedId] = useState(buildings[0]?.id ?? '')

  const level = (id: string) => meta.levels[id] ?? 1
  const fragments = (id: string) => meta.fragments[id] ?? 0
  const needed = (id: string) => META_RULES.levelFragments(level(id))
  const ready = (b: Building) =>
    isUnlocked(b, meta) &&
    level(b.id) < META_RULES.maxLevel &&
    fragments(b.id) >= needed(b.id) &&
    meta.renown >= META_RULES.levelRenown(level(b.id))

  const shown = buildings.filter((b) => filter === 'all' || b.faction === filter)
  const owned = buildings.filter((b) => isUnlocked(b, meta)).length
  const readyCount = buildings.filter(ready).length
  const selected = buildings.find((b) => b.id === selectedId) ?? buildings[0]

  return (
    <div className={common.columns}>
      <section>
        <div className={styles.toolbar}>
          <Segmented label="Royaume" options={FILTERS} value={filter} onChange={setFilter} />
          <span className={common.muted}>
            {owned} / {buildings.length} · {readyCount} amélioration
            {readyCount > 1 ? 's' : ''} prête{readyCount > 1 ? 's' : ''}
          </span>
        </div>
        <div className={styles.tokens}>
          {shown.map((b) => {
            const locked = !isUnlocked(b, meta)
            return (
              <CollectionToken
                key={b.id}
                name={b.name}
                faction={b.faction}
                rarity={b.rarity}
                level={level(b.id)}
                fragments={fragments(b.id)}
                needed={needed(b.id)}
                locked={locked}
                cost={locked && b.unlock === 'renown' ? unlockCost(b) : undefined}
                selected={b.id === selected?.id}
                ready={ready(b)}
                art={
                  <BuildingModel
                    building={b}
                    fallback={
                      <ShapeLoad shape={b.shape} color={`var(--kp-color-faction-${b.faction})`} />
                    }
                  />
                }
                onClick={() => setSelectedId(b.id)}
              />
            )
          })}
        </div>
      </section>
      {selected && (
        <aside className={`${common.stack} ${styles.side}`}>
          <BuildingPreview building={selected} hint="" />
          <Panel title={isUnlocked(selected, meta) ? `Niveau ${level(selected.id)}` : 'Verrouillé'}>
            {isUnlocked(selected, meta) ? (
              level(selected.id) >= META_RULES.maxLevel ? (
                <p>Niveau maximal atteint.</p>
              ) : (
                <>
                  <p>
                    Fragments : {fragments(selected.id)} / {needed(selected.id)}. Chaque niveau
                    ajoute {Math.round(DEFAULT_RULES.permanentLevelBonus * 100)} % aux stats.
                  </p>
                  <PlateButton
                    intent="buy"
                    icon="hammer"
                    disabled={!ready(selected)}
                    onClick={() => upgradeLevel(selected.id)}
                  >
                    Améliorer · {META_RULES.levelRenown(level(selected.id))} Renommée
                  </PlateButton>
                </>
              )
            ) : selected.unlock === 'renown' ? (
              <>
                <p>Ce bâtiment s'achète avec de la Renommée, ou sort d'un coffre de fin de run.</p>
                <PlateButton
                  intent="buy"
                  icon="lock"
                  disabled={meta.renown < unlockCost(selected)}
                  onClick={() => buyUnlock(selected.id)}
                >
                  Débloquer · {unlockCost(selected)} Renommée
                </PlateButton>
              </>
            ) : (
              <p>Débloque le royaume {FACTION_LABELS[selected.faction]} pour l'obtenir.</p>
            )}
          </Panel>
        </aside>
      )}
    </div>
  )
}

const BONUS_LABELS: Record<BonusId, { label: string; symbol: string; unit: string }> = {
  seals: { label: 'Sceaux de départ', symbol: 'c-seal', unit: 'Sceau' },
  lives: { label: 'Vie supplémentaire', symbol: 'c-heart', unit: 'vie' },
  reserve: { label: 'Place de Réserve royale', symbol: 'i-chest', unit: 'place' },
  food: { label: 'Nourriture de départ', symbol: 'i-food', unit: RESOURCE_LABELS.food },
  gold: { label: 'Or de départ', symbol: 'i-gold', unit: RESOURCE_LABELS.gold },
  wood: { label: 'Bois de départ', symbol: 'i-wood', unit: RESOURCE_LABELS.wood },
  stone: { label: 'Pierre de départ', symbol: 'i-stone', unit: RESOURCE_LABELS.stone },
}

function Bonuses() {
  const meta = useGame((s) => s.meta)
  const buyBonus = useGame((s) => s.buyBonus)
  return (
    <ul className={styles.bonuses}>
      {BONUS_IDS.map((id) => {
        const rule = META_RULES.bonuses[id]
        const rank = meta.bonuses[id] ?? 0
        const maxed = rank >= rule.ranks
        const cost = bonusCost(id, rank)
        const info = BONUS_LABELS[id]
        return (
          <li key={id} className={styles.bonus}>
            <SpriteSymbol id={info.symbol} width={34} />
            <div className={styles.bonusText}>
              <strong>{info.label}</strong>
              <small>
                +{rule.perRank} {info.unit} par rang
              </small>
            </div>
            <span className={styles.pips} role="img" aria-label={`Rang ${rank} sur ${rule.ranks}`}>
              {Array.from({ length: rule.ranks }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: rangs fixes
                <span key={i} className={i < rank ? styles.pipOn : styles.pip} />
              ))}
            </span>
            {maxed ? (
              <span className={styles.maxed}>
                <Icon name="check" size={16} /> Maximum
              </span>
            ) : (
              <PlateButton
                intent="buy"
                small
                disabled={meta.renown < cost}
                onClick={() => buyBonus(id)}
              >
                <SpriteSymbol id="c-renown" width={16} label="Renommée" /> {cost}
              </PlateButton>
            )}
          </li>
        )
      })}
    </ul>
  )
}

const pct = (n: number) => `${Math.round(n * 100)} %`
const STATUS_TEXT = {
  burn: `${DEFAULT_RULES.burnDamagePerSecond} dégât par seconde et par charge ; perd une charge toutes les ${DEFAULT_RULES.burnDecaySeconds} s.`,
  plague: `−${pct(DEFAULT_RULES.plagueHealing)} de soins reçus par charge.`,
  siege: `+${pct(DEFAULT_RULES.siegeCooldown)} aux temps de recharge ennemis par charge (${DEFAULT_RULES.siegeMaxStacks} au plus).`,
  morale: `+${pct(DEFAULT_RULES.moraleDamage)} de dégâts par charge ; perd une charge toutes les ${DEFAULT_RULES.moraleDecaySeconds} s.`,
  vigilance: `+${pct(DEFAULT_RULES.vigilanceAccuracy)} de précision par charge.`,
  smoke: `−${pct(DEFAULT_RULES.smokeAccuracy)} de précision par charge.`,
  fervor: `+${pct(DEFAULT_RULES.fervorSpeed)} de vitesse de déclenchement par charge.`,
} as const

const TRIGGER_TEXT = {
  active: 'Agit à chaque fin de recharge : frappe, tir, sort.',
  production: 'Produit des ressources à chaque fin de recharge.',
  passive: 'Bonus permanent, sans recharge.',
  combatStart: 'Agit une fois, au début du combat.',
  roundEnd: 'Agit après le combat, entre deux manches.',
} as const

const RESOURCE_TEXT = {
  food: 'Endurance : les militaires en consomment à chaque frappe.',
  gold: 'Mana : magie, mercenaires, gros bâtiments.',
  wood: 'Munitions : tirs et engins de siège.',
  stone: 'Défense : Armure active et réparations.',
} as const

function Codex() {
  const [relic, setRelic] = useState<string | null>(null)
  return (
    <div className={styles.codex}>
      <Panel title="Statuts">
        <dl className={styles.defs}>
          {(Object.keys(STATUS_TEXT) as (keyof typeof STATUS_TEXT)[]).map((s) => (
            <div key={s}>
              <dt>
                <Icon name={STATUS_ICONS[s]} size={20} /> {STATUS_LABELS[s]}
              </dt>
              <dd>{STATUS_TEXT[s]}</dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel title="Déclencheurs">
        <dl className={styles.defs}>
          {(Object.keys(TRIGGER_TEXT) as (keyof typeof TRIGGER_TEXT)[]).map((t) => (
            <div key={t}>
              <dt>{TRIGGER_LABELS[t]}</dt>
              <dd>{TRIGGER_TEXT[t]}</dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel title="Ressources">
        <dl className={styles.defs}>
          {(Object.keys(RESOURCE_TEXT) as (keyof typeof RESOURCE_TEXT)[]).map((r) => (
            <div key={r}>
              <dt>
                <Icon name={r} size={20} /> {RESOURCE_LABELS[r]}
              </dt>
              <dd>
                {RESOURCE_TEXT[r]} Départ : {DEFAULT_RULES.startingStock[r]}, maximum{' '}
                {DEFAULT_RULES.maxStock}.
              </dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel title="Placement">
        <ul className={styles.rules}>
          <li>On ne construit que sur une parcelle ; la Village Square est déjà posée.</li>
          <li>
            Les parcelles s'achètent au chariot, pivotent et se vendent tant qu'elles sont vides.
          </li>
          <li>Trois exemplaires du même bâtiment au même niveau fusionnent (niveau 3 au plus).</li>
          <li>Les effets « adjacent » comptent les quatre cases voisines du bâtiment.</li>
        </ul>
      </Panel>
      <Panel title="Reliques" className={styles.relics}>
        <div className={styles.relicGrid}>
          {relics.map((r) => (
            <div key={r.id} className={relicSupported(r.id) ? undefined : styles.soon}>
              <RelicNiche
                name={r.name}
                category={r.category}
                rarityLabel={RARITY_LABELS[r.rarity]}
                source={RELIC_SOURCE_LABELS[r.source]}
                effect={r.effectText}
                chosen={relic === r.id}
                onClick={() => setRelic(relic === r.id ? null : r.id)}
              />
              {!relicSupported(r.id) && (
                <small className={styles.soonLabel}>Pas encore en jeu</small>
              )}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  )
}
