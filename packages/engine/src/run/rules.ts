import type { Rarity } from '../types.js'

/**
 * Règles de la run. Le GDD (§2, §9) laisse ces valeurs à l'équilibrage : celles-ci sont des
 * suppositions provisoires pour rendre la run jouable, à remplacer par celles du tableur.
 */
export interface RunRules {
  startingSeals: number
  lives: number
  winsToWin: number
  /** Chariots de bâtiments dans la caravane (GDD §7 : 5). */
  shopSize: number
  /** Un chariot de parcelle en plus des bâtiments (supposition). */
  plotOffers: number
  rerollBase: number
  /** Coût d'une réservation (GDD §2.2 : 1 Sceau ; le design la montre gratuite, §10). */
  pinCost: number
  sellRatio: number
  /** Revenu de fin de manche : base + par manche (plafonné) + bonus de victoire. */
  incomeBase: number
  incomePerRound: number
  incomeRoundCap: number
  winBonus: number
  /** Emplacements de la Réserve royale (design ; le GDD parle de réserve en boutique). */
  reserveSlots: number
  maxLevel: number
  /** Une manche sur `eliteEvery` est un combat d'élite ; le gagner donne une relique. */
  eliteEvery: number
  eliteBudgetFactor: number
  relicChoices: number
  legendaryFromRound: number
  /** Poids de rareté par manche (la dernière ligne vaut pour les manches suivantes). */
  rarityWeights: readonly Record<Rarity, number>[]
}

export const RUN_RULES: RunRules = {
  startingSeals: 10,
  lives: 5,
  winsToWin: 10,
  shopSize: 5,
  plotOffers: 1,
  rerollBase: 1,
  pinCost: 1,
  sellRatio: 0.5,
  incomeBase: 5,
  incomePerRound: 1,
  incomeRoundCap: 5,
  winBonus: 2,
  reserveSlots: 2,
  maxLevel: 3,
  eliteEvery: 3,
  eliteBudgetFactor: 1.3,
  relicChoices: 3,
  legendaryFromRound: 6,
  rarityWeights: [
    { common: 80, rare: 20, epic: 0, legendary: 0 },
    { common: 70, rare: 27, epic: 3, legendary: 0 },
    { common: 60, rare: 32, epic: 8, legendary: 0 },
    { common: 50, rare: 35, epic: 13, legendary: 2 },
    { common: 45, rare: 35, epic: 16, legendary: 4 },
    { common: 40, rare: 35, epic: 19, legendary: 6 },
  ],
}

/** Revenu de fin de manche (avant reliques). */
export function income(rules: RunRules, round: number, won: boolean): number {
  return (
    rules.incomeBase +
    Math.min(rules.incomeRoundCap, rules.incomePerRound * round) +
    (won ? rules.winBonus : 0)
  )
}
