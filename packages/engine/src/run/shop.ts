import { RELICS } from '../effects/relics.js'
import type { Rng } from '../rng/rng.js'
import type { Rarity } from '../types.js'
import type { RunRules } from './rules.js'
import type {
  CatalogBuilding,
  CatalogPlot,
  Offer,
  PlayableFaction,
  RunCatalog,
  RunMeta,
} from './types.js'

export const RARITIES: readonly Rarity[] = ['common', 'rare', 'epic', 'legendary']

/** Graine dérivée (FNV-1a) : chaque tirage de la run a sa propre graine, reproductible. */
export function deriveSeed(...parts: (string | number)[]): number {
  let h = 0x811c9dc5
  for (const ch of parts.join('|')) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

/** Un bâtiment est-il disponible pour cette méta ? */
export function isUnlocked(b: CatalogBuilding, meta: RunMeta): boolean {
  if (b.unlock === 'start') return true
  if (b.unlock === 'kingdom') {
    return b.faction !== 'neutral' && meta.unlockedFactions.includes(b.faction)
  }
  return meta.unlockedBuildings.includes(b.id)
}

/** Bâtiments qui peuvent apparaître en boutique : faction choisie et neutres, débloqués. */
export function buildingPool(
  catalog: RunCatalog,
  faction: PlayableFaction,
  meta: RunMeta,
): CatalogBuilding[] {
  return catalog.buildings.filter(
    (b) => (b.faction === 'neutral' || b.faction === faction) && isUnlocked(b, meta),
  )
}

export function plotPool(catalog: RunCatalog, faction: PlayableFaction): CatalogPlot[] {
  return catalog.plots.filter((p) => p.price > 0 && (p.faction === 'any' || p.faction === faction))
}

export interface RarityOptions {
  round: number
  lucky: boolean
  earlyLegendaries: boolean
}

export function rarityWeights(rules: RunRules, o: RarityOptions): Record<Rarity, number> {
  const table = rules.rarityWeights
  const base = table[Math.min(table.length - 1, Math.max(0, o.round - 1))] ?? {
    common: 1,
    rare: 0,
    epic: 0,
    legendary: 0,
  }
  const w = { ...base }
  const legendaryFrom = o.earlyLegendaries ? 5 : rules.legendaryFromRound
  if (o.round < legendaryFrom) w.legendary = 0
  else if (w.legendary === 0) w.legendary = 2
  if (o.lucky) {
    // +10 % de chances d'une rareté supérieure : on déplace 10 points des Communs.
    const moved = Math.min(10, w.common)
    w.common -= moved
    w.rare += moved * 0.6
    w.epic += moved * 0.3
    if (o.round >= legendaryFrom) w.legendary += moved * 0.1
    else w.rare += moved * 0.1
  }
  return w
}

export function pickRarity(rng: Rng, weights: Record<Rarity, number>): Rarity {
  const total = RARITIES.reduce((n, r) => n + weights[r], 0)
  let roll = rng.next() * total
  for (const r of RARITIES) {
    roll -= weights[r]
    if (roll < 0) return r
  }
  return 'common'
}

/** Tire un élément de `pool` selon les poids de rareté (repli sur une rareté présente). */
export function pickByRarity<T extends { rarity: Rarity }>(
  rng: Rng,
  pool: readonly T[],
  weights: Record<Rarity, number>,
): T | undefined {
  if (pool.length === 0) return undefined
  const present = { ...weights }
  for (const r of RARITIES) if (!pool.some((x) => x.rarity === r)) present[r] = 0
  if (RARITIES.every((r) => present[r] <= 0)) return pool[rng.int(0, pool.length - 1)]
  const rarity = pickRarity(rng, present)
  const options = pool.filter((x) => x.rarity === rarity)
  return options[rng.int(0, options.length - 1)]
}

export interface RollInput {
  rules: RunRules
  catalog: RunCatalog
  meta: RunMeta
  faction: PlayableFaction
  round: number
  relics: readonly string[]
  /** Offres épinglées gardées (même prix). */
  kept: readonly Offer[]
  /** Ingrédients qui complèteraient une recette commencée. */
  wanted?: readonly string[]
  rng: Rng
}

/** Prix d'un bâtiment en boutique, reliques comprises. */
export function buildingPrice(b: CatalogBuilding, relics: readonly string[]): number {
  const discount = b.rarity === 'common' && relics.some((r) => RELICS[r]?.run === 'commonDiscount')
  return Math.max(0, b.price - (discount ? 1 : 0))
}

/** Nouvelle caravane : les offres épinglées restent, le reste est tiré au sort. */
export function rollOffers(input: RollInput): Offer[] {
  const { rules, catalog, meta, faction, round, relics, kept, rng } = input
  const has = (effect: string) => relics.some((r) => RELICS[r]?.run === effect)
  const weights = rarityWeights(rules, {
    round,
    lucky: has('luckyRarity'),
    earlyLegendaries: has('earlyLegendaries'),
  })
  const buildingSlots = rules.shopSize + (has('extraShopSlot') ? 1 : 0)
  const pool = buildingPool(catalog, faction, meta)
  const plots = plotPool(catalog, faction)

  const keptBuildings = kept.filter((o) => o.kind === 'building' && o.pinned && !o.sold)
  const keptPlots = kept.filter((o) => o.kind === 'plot' && o.pinned && !o.sold)
  const offers: Offer[] = [...keptBuildings]
  while (offers.length < buildingSlots) {
    const b = pickByRarity(rng, pool, weights)
    if (!b) break
    offers.push({
      kind: 'building',
      id: b.id,
      price: buildingPrice(b, relics),
      pinned: false,
      sold: false,
    })
  }
  const plotOffers: Offer[] = [...keptPlots]
  const neutral = plots.filter((p) => rules.neutralPlots.includes(p.id))
  for (const slot of rules.plotOffers.slice(keptPlots.length)) {
    if (slot.chance < 1 && !rng.chance(slot.chance)) continue
    const p = pickByRarity(rng, slot.neutral && neutral.length > 0 ? neutral : plots, weights)
    if (!p) continue
    plotOffers.push({ kind: 'plot', id: p.id, price: p.price, pinned: false, sold: false })
  }
  // L'ingrédient attendu prend la place de la dernière offre de bâtiment, si elle est nouvelle.
  const last = offers.length - 1
  const wanted = pool.filter(
    (b) => input.wanted?.includes(b.id) && !offers.some((o) => o.id === b.id),
  )
  if (wanted.length > 0 && last >= keptBuildings.length && rng.chance(rules.recipeOfferChance)) {
    const b = wanted[rng.int(0, wanted.length - 1)] as CatalogBuilding
    offers[last] = {
      kind: 'building',
      id: b.id,
      price: buildingPrice(b, relics),
      pinned: false,
      sold: false,
    }
  }
  // Soldes tirées en dernier, sur les offres nouvelles : une offre épinglée garde son prix.
  return [...offers, ...plotOffers].map((o) =>
    !o.pinned && rng.chance(rules.saleChance) ? { ...o, price: Math.ceil(o.price / 2) } : o,
  )
}

/** Coût de la prochaine relance. */
export function rerollCost(rules: RunRules, rerolls: number, relics: readonly string[]): number {
  const free = rerolls === 0 && relics.some((r) => RELICS[r]?.run === 'freeFirstReroll')
  return free ? 0 : rules.rerollBase + rerolls
}
