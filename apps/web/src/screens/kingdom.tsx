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
import { FACTIONS } from '@/game/catalog'
import { useContent, useT } from '@/i18n'
import { useGame } from '@/state/store'
import { useHydrated } from '@/state/use-hydrated'
import { Panel, PlateButton, Segmented, STATUS_ICONS } from '@/ui/components'
import { Icon, SpriteSymbol } from '@/ui/icon'
import { CollectionToken, RelicNiche, ScreenBar, Tabs } from '@/ui/kit'
import { World } from '@/ui/world'
import styles from './kingdom.module.css'
import common from './screens.module.css'

type Tab = 'collection' | 'bonus' | 'codex'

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

  const t = useT()
  const k = t.kingdom
  const tabs = [
    { value: 'collection', label: k.tabs.collection },
    { value: 'bonus', label: k.tabs.bonus },
    { value: 'codex', label: k.tabs.codex },
  ] as const

  const change = (next: Tab) => {
    setTab(next)
    router.replace(next === 'collection' ? '/kingdom' : `/kingdom?tab=${next}`, { scroll: false })
  }

  return (
    <World scene="clearing">
      <ScreenBar back="/" backLabel={k.menu} title={k.title} renown={meta.renown} />
      <div className={common.page}>
        <Tabs tabs={tabs} value={tab} onChange={change} label={k.sections} />
        <div className={styles.sheet}>
          {!hydrated ? (
            <p className={common.muted}>{t.common.loading}</p>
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

function Collection() {
  const meta = useGame((s) => s.meta)
  const buyUnlock = useGame((s) => s.buyUnlock)
  const upgradeLevel = useGame((s) => s.upgradeLevel)
  const [filter, setFilter] = useState<FactionFilter>('all')
  const [selectedId, setSelectedId] = useState(buildings[0]?.id ?? '')
  const t = useT()
  const k = t.kingdom
  const content = useContent()
  const filters: readonly { value: FactionFilter; label: string }[] = [
    { value: 'all', label: k.allFactions },
    ...FACTIONS.map((f) => ({ value: f, label: t.labels.factions[f] })),
  ]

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
          <Segmented label={k.filter} options={filters} value={filter} onChange={setFilter} />
          <span className={common.muted}>{k.owned(owned, buildings.length, readyCount)}</span>
        </div>
        <div className={styles.tokens}>
          {shown.map((b) => {
            const locked = !isUnlocked(b, meta)
            return (
              <CollectionToken
                key={b.id}
                name={content.name(b.id)}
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
          <Panel title={isUnlocked(selected, meta) ? k.level(level(selected.id)) : k.locked}>
            {isUnlocked(selected, meta) ? (
              level(selected.id) >= META_RULES.maxLevel ? (
                <p>{k.maxLevel}</p>
              ) : (
                <>
                  <p>
                    {k.fragments(
                      fragments(selected.id),
                      needed(selected.id),
                      Math.round(DEFAULT_RULES.permanentLevelBonus * 100),
                    )}
                  </p>
                  <PlateButton
                    intent="buy"
                    icon="hammer"
                    disabled={!ready(selected)}
                    onClick={() => upgradeLevel(selected.id)}
                  >
                    {k.upgrade(META_RULES.levelRenown(level(selected.id)))}
                  </PlateButton>
                </>
              )
            ) : selected.unlock === 'renown' ? (
              <>
                <p>{k.buyHint}</p>
                <PlateButton
                  intent="buy"
                  icon="lock"
                  disabled={meta.renown < unlockCost(selected)}
                  onClick={() => buyUnlock(selected.id)}
                >
                  {k.unlock(unlockCost(selected))}
                </PlateButton>
              </>
            ) : (
              <p>{k.unlockKingdom(t.labels.factions[selected.faction])}</p>
            )}
          </Panel>
        </aside>
      )}
    </div>
  )
}

const BONUS_SYMBOLS: Record<BonusId, string> = {
  seals: 'c-seal',
  lives: 'c-heart',
  reserve: 'i-chest',
  food: 'i-food',
  gold: 'i-gold',
  wood: 'i-wood',
  stone: 'i-stone',
}

function Bonuses() {
  const meta = useGame((s) => s.meta)
  const buyBonus = useGame((s) => s.buyBonus)
  const t = useT()
  const k = t.kingdom
  return (
    <ul className={styles.bonuses}>
      {BONUS_IDS.map((id) => {
        const rule = META_RULES.bonuses[id]
        const rank = meta.bonuses[id] ?? 0
        const maxed = rank >= rule.ranks
        const cost = bonusCost(id, rank)
        const info = k.bonuses[id]
        return (
          <li key={id} className={styles.bonus}>
            <SpriteSymbol id={BONUS_SYMBOLS[id]} width={34} />
            <div className={styles.bonusText}>
              <strong>{info.label}</strong>
              <small>{info.perRank(rule.perRank)}</small>
            </div>
            <span className={styles.pips} role="img" aria-label={k.rank(rank, rule.ranks)}>
              {Array.from({ length: rule.ranks }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: rangs fixes
                <span key={i} className={i < rank ? styles.pipOn : styles.pip} />
              ))}
            </span>
            {maxed ? (
              <span className={styles.maxed}>
                <Icon name="check" size={16} /> {k.maximum}
              </span>
            ) : (
              <PlateButton
                intent="buy"
                small
                disabled={meta.renown < cost}
                onClick={() => buyBonus(id)}
              >
                <SpriteSymbol id="c-renown" width={16} label={t.ui.renown} /> {cost}
              </PlateButton>
            )}
          </li>
        )
      })}
    </ul>
  )
}

const pct = (n: number) => Math.round(n * 100)
const STATUS_KEYS = ['burn', 'plague', 'siege', 'morale', 'vigilance', 'smoke', 'fervor'] as const
const TRIGGER_KEYS = ['active', 'production', 'passive', 'combatStart', 'roundEnd'] as const
const RESOURCE_KEYS = ['food', 'gold', 'wood', 'stone'] as const

function Codex() {
  const [relic, setRelic] = useState<string | null>(null)
  const t = useT()
  const x = t.codex
  const content = useContent()
  const R = DEFAULT_RULES
  const statusText = {
    burn: x.statuses.burn(R.burnDamagePerSecond, R.burnDecaySeconds),
    plague: x.statuses.plague(pct(R.plagueHealing)),
    siege: x.statuses.siege(pct(R.siegeCooldown), R.siegeMaxStacks),
    morale: x.statuses.morale(pct(R.moraleDamage), R.moraleDecaySeconds),
    vigilance: x.statuses.vigilance(pct(R.vigilanceAccuracy)),
    smoke: x.statuses.smoke(pct(R.smokeAccuracy)),
    fervor: x.statuses.fervor(pct(R.fervorSpeed)),
  }
  return (
    <div className={styles.codex}>
      <Panel title={x.statusesTitle}>
        <dl className={styles.defs}>
          {STATUS_KEYS.map((s) => (
            <div key={s}>
              <dt>
                <Icon name={STATUS_ICONS[s]} size={20} /> {t.labels.statuses[s]}
              </dt>
              <dd>{statusText[s]}</dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel title={x.triggersTitle}>
        <dl className={styles.defs}>
          {TRIGGER_KEYS.map((trigger) => (
            <div key={trigger}>
              <dt>{t.labels.triggers[trigger]}</dt>
              <dd>{x.triggers[trigger]}</dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel title={x.resourcesTitle}>
        <dl className={styles.defs}>
          {RESOURCE_KEYS.map((r) => (
            <div key={r}>
              <dt>
                <Icon name={r} size={20} /> {t.labels.resources[r]}
              </dt>
              <dd>
                {x.resources[r]} {x.stock(R.startingStock[r], R.maxStock)}
              </dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel title={x.placementTitle}>
        <ul className={styles.rules}>
          {x.placement.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </Panel>
      <Panel title={x.relicsTitle} className={styles.relics}>
        <div className={styles.relicGrid}>
          {relics.map((r) => (
            <div key={r.id} className={relicSupported(r.id) ? undefined : styles.soon}>
              <RelicNiche
                name={content.name(r.id)}
                assetName={r.name}
                category={r.category}
                rarityLabel={t.labels.rarities[r.rarity]}
                source={t.labels.relicSources[r.source]}
                effect={content.effect(r.id)}
                chosen={relic === r.id}
                onClick={() => setRelic(relic === r.id ? null : r.id)}
              />
              {!relicSupported(r.id) && <small className={styles.soonLabel}>{x.soon}</small>}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  )
}
