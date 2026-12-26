import { Rng } from '../rng/rng.js'
import type { Rarity, Resource } from '../types.js'
import { deriveSeed, isUnlocked } from './shop.js'
import type { CatalogBuilding, PlayableFaction, RunCatalog, RunMeta, RunState } from './types.js'

/**
 * Méta-progression (GDD §5). Les valeurs ne sont pas fixées par le tableur (GDD §9) : ce sont
 * des suppositions provisoires.
 */
export const META_RULES = {
  renownPerWin: 10,
  renownForVictory: 30,
  /** Fragments par victoire, répartis entre les bâtiments du royaume final. */
  fragmentsPerWin: 3,
  /** Victoires à partir desquelles le coffre débloque un bâtiment. */
  unlockFromWins: 5,
  maxLevel: 10,
  /** Fragments et Renommée pour passer du niveau n au niveau n + 1. */
  levelFragments: (level: number) => 2 * level,
  levelRenown: (level: number) => 10 * level,
  factionCost: 250,
  unlockCost: { common: 20, rare: 40, epic: 80, legendary: 150 } as Record<Rarity, number>,
  bonuses: {
    seals: { perRank: 1, ranks: 3, cost: 100 },
    lives: { perRank: 1, ranks: 1, cost: 300 },
    reserve: { perRank: 1, ranks: 2, cost: 150 },
    food: { perRank: 2, ranks: 3, cost: 50 },
    gold: { perRank: 2, ranks: 3, cost: 50 },
    wood: { perRank: 2, ranks: 3, cost: 50 },
    stone: { perRank: 2, ranks: 3, cost: 50 },
  },
} as const

export type BonusId = keyof typeof META_RULES.bonuses
export const BONUS_IDS = Object.keys(META_RULES.bonuses) as BonusId[]

/** Coût du prochain rang d'un bonus (le prix monte avec le rang). */
export function bonusCost(id: BonusId, rank: number): number {
  return META_RULES.bonuses[id].cost * (rank + 1)
}

/** État sérialisable de la méta. */
export interface MetaState extends RunMeta {
  version: 1
  renown: number
  fragments: Record<string, number>
  runs: number
  bestWins: number
}

export function initialMeta(): MetaState {
  return {
    version: 1,
    renown: 0,
    unlockedBuildings: [],
    unlockedFactions: ['crown'],
    levels: {},
    bonuses: {},
    fragments: {},
    runs: 0,
    bestWins: 0,
  }
}

export interface RunRewards {
  renown: number
  fragments: Record<string, number>
  unlocked: string | null
}

/** Coffre de fin de run : Renommée selon les victoires, fragments, parfois un déblocage. */
export function runRewards(run: RunState, meta: MetaState, catalog: RunCatalog): RunRewards {
  const rng = new Rng(deriveSeed(run.seed, 'chest'))
  const renown =
    run.wins * META_RULES.renownPerWin +
    (run.outcome === 'victory' ? META_RULES.renownForVictory : 0)
  const fragments: Record<string, number> = {}
  // Une évolution n'a pas de niveau permanent : ses fragments vont à ses ingrédients.
  const partsOf = (id: string) => catalog.evolutions?.find((e) => e.id === id)?.ingredients ?? [id]
  const owned = [
    ...new Set([...run.buildings, ...run.reserve].flatMap((b) => partsOf(b.buildingId))),
  ]
  const total = run.wins * META_RULES.fragmentsPerWin
  if (owned.length > 0) {
    for (let i = 0; i < total; i++) {
      const id = owned[rng.int(0, owned.length - 1)]
      if (id) fragments[id] = (fragments[id] ?? 0) + 1
    }
  }
  let unlocked: string | null = null
  if (run.wins >= META_RULES.unlockFromWins) {
    const locked = catalog.buildings.filter(
      (b) =>
        b.unlock === 'renown' &&
        !isUnlocked(b, meta) &&
        (b.faction === 'neutral' || b.faction === run.faction),
    )
    unlocked = locked[rng.int(0, Math.max(0, locked.length - 1))]?.id ?? null
  }
  return { renown, fragments, unlocked }
}

export function applyRewards(meta: MetaState, run: RunState, rewards: RunRewards): MetaState {
  const fragments = { ...meta.fragments }
  for (const [id, n] of Object.entries(rewards.fragments)) fragments[id] = (fragments[id] ?? 0) + n
  return {
    ...meta,
    renown: meta.renown + rewards.renown,
    fragments,
    unlockedBuildings: rewards.unlocked
      ? [...meta.unlockedBuildings, rewards.unlocked]
      : [...meta.unlockedBuildings],
    runs: meta.runs + 1,
    bestWins: Math.max(meta.bestWins, run.wins),
  }
}

export type MetaOutcome =
  | { ok: true; meta: MetaState }
  | { ok: false; reason: 'renown' | 'fragments' | 'max' | 'unknown' }

export function buyFaction(meta: MetaState, faction: PlayableFaction): MetaOutcome {
  if (meta.unlockedFactions.includes(faction)) return { ok: false, reason: 'max' }
  if (meta.renown < META_RULES.factionCost) return { ok: false, reason: 'renown' }
  return {
    ok: true,
    meta: {
      ...meta,
      renown: meta.renown - META_RULES.factionCost,
      unlockedFactions: [...meta.unlockedFactions, faction],
    },
  }
}

export function unlockCost(b: CatalogBuilding): number {
  return META_RULES.unlockCost[b.rarity]
}

export function buyUnlock(meta: MetaState, b: CatalogBuilding): MetaOutcome {
  if (b.unlock !== 'renown') return { ok: false, reason: 'unknown' }
  if (meta.unlockedBuildings.includes(b.id)) return { ok: false, reason: 'max' }
  const cost = unlockCost(b)
  if (meta.renown < cost) return { ok: false, reason: 'renown' }
  return {
    ok: true,
    meta: {
      ...meta,
      renown: meta.renown - cost,
      unlockedBuildings: [...meta.unlockedBuildings, b.id],
    },
  }
}

export function upgradeLevel(meta: MetaState, buildingId: string): MetaOutcome {
  const level = meta.levels[buildingId] ?? 1
  if (level >= META_RULES.maxLevel) return { ok: false, reason: 'max' }
  const fragments = META_RULES.levelFragments(level)
  const renown = META_RULES.levelRenown(level)
  if ((meta.fragments[buildingId] ?? 0) < fragments) return { ok: false, reason: 'fragments' }
  if (meta.renown < renown) return { ok: false, reason: 'renown' }
  return {
    ok: true,
    meta: {
      ...meta,
      renown: meta.renown - renown,
      fragments: { ...meta.fragments, [buildingId]: (meta.fragments[buildingId] ?? 0) - fragments },
      levels: { ...meta.levels, [buildingId]: level + 1 },
    },
  }
}

export function buyBonus(meta: MetaState, id: BonusId): MetaOutcome {
  const rank = meta.bonuses[id] ?? 0
  if (rank >= META_RULES.bonuses[id].ranks) return { ok: false, reason: 'max' }
  const cost = bonusCost(id, rank)
  if (meta.renown < cost) return { ok: false, reason: 'renown' }
  return {
    ok: true,
    meta: { ...meta, renown: meta.renown - cost, bonuses: { ...meta.bonuses, [id]: rank + 1 } },
  }
}

/** Libellé de ressource d'un bonus de stock de départ. */
export function isStockBonus(id: BonusId): id is Resource {
  return id === 'food' || id === 'gold' || id === 'wood' || id === 'stone'
}
