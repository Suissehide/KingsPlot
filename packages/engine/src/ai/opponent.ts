import { BOARD_HEIGHT, BOARD_WIDTH, Board, type Placement, type Rotation } from '../grid/grid.js'
import { Rng } from '../rng/rng.js'
import { income, type RunRules } from '../run/rules.js'
import { deriveSeed, pickByRarity, rarityWeights } from '../run/shop.js'
import { PLAYABLE_FACTIONS, type PlayableFaction, type RunCatalog } from '../run/types.js'
import type { ShapeId } from '../types.js'

export interface Opponent {
  name: string
  faction: PlayableFaction
  elite: boolean
  placements: Placement[]
}

const NAMES = [
  'Val-Doré',
  'Hautepierre',
  'Brumecombe',
  'Roche-aux-Corbeaux',
  'Fontclaire',
  'Mornelande',
  'Clairbois',
  'Pierrefeu',
  'Combe-Grise',
  'Belleroche',
  'Sombreval',
  'Ormeval',
]

/** Budget en Sceaux d'un royaume adverse : ce qu'un joueur aurait gagné jusqu'ici. */
export function opponentBudget(rules: RunRules, round: number, elite: boolean): number {
  let total = rules.startingSeals
  for (let r = 1; r < round; r++) total += income(rules, r, r % 2 === 0)
  return Math.round(total * (elite ? rules.eliteBudgetFactor : 1))
}

/**
 * Royaume adverse généré (GDD §6, V1) : faction au hasard, achats au hasard selon le budget de
 * la manche, fusion des doublons, placement au hasard. Toutes les unités du tableur sont
 * disponibles pour l'adversaire, sans déblocage.
 */
export function generateOpponent(
  catalog: RunCatalog,
  rules: RunRules,
  seed: number,
  round: number,
  elite: boolean,
): Opponent {
  const rng = new Rng(deriveSeed(seed, 'opponent', round))
  const faction = PLAYABLE_FACTIONS[rng.int(0, PLAYABLE_FACTIONS.length - 1)] ?? 'crown'
  const name = NAMES[rng.int(0, NAMES.length - 1)] ?? 'Val-Doré'
  const pool = catalog.buildings.filter((b) => b.faction === 'neutral' || b.faction === faction)
  const weights = rarityWeights(rules, { round, lucky: elite, earlyLegendaries: false })
  const shapeOf = (id: string) => {
    const b = catalog.buildings.find((x) => x.id === id)
    if (!b) throw new Error(`Bâtiment inconnu : ${id}`)
    return b.shape
  }

  let budget = opponentBudget(rules, round, elite)
  const placements: Placement[] = []
  let uid = 0
  for (let tries = 0; tries < 60 && budget > 0; tries++) {
    const b = pickByRarity(rng, pool, weights)
    if (!b || b.price > budget) continue
    // Fusion d'abord : un doublon de même niveau monte d'un niveau.
    const twin = placements.find((p) => p.buildingId === b.id && (p.level ?? 1) < rules.maxLevel)
    if (twin) {
      twin.level = (twin.level ?? 1) + 1
      budget -= b.price
      continue
    }
    const spot = findSpot(rng, placements, b.id, shapeOf)
    if (!spot) continue
    placements.push({ uid: `B-${++uid}`, buildingId: b.id, level: 1, ...spot })
    budget -= b.price
  }
  return { name, faction, elite, placements }
}

function findSpot(
  rng: Rng,
  placed: readonly Placement[],
  buildingId: string,
  shapeOf: (id: string) => ShapeId,
): { origin: { x: number; y: number }; rotation: Rotation } | undefined {
  for (let i = 0; i < 30; i++) {
    const candidate: Placement = {
      uid: '__try__',
      buildingId,
      origin: { x: rng.int(0, BOARD_WIDTH - 1), y: rng.int(0, BOARD_HEIGHT - 1) },
      rotation: rng.int(0, 3) as Rotation,
    }
    if (Board.validate([...placed, candidate], shapeOf).length === 0) {
      return { origin: candidate.origin, rotation: candidate.rotation }
    }
  }
  return undefined
}
