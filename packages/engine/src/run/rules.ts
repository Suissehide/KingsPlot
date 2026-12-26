import type { Rotation } from '../grid/grid.js'
import type { Rarity } from '../types.js'

/**
 * Règles de la run. Le GDD (§2, §9) laisse ces valeurs à l'équilibrage : celles-ci sont des
 * suppositions provisoires pour rendre la run jouable, à remplacer par celles du tableur.
 */
export interface RunRules {
  startingSeals: number
  /**
   * Bâtiments posés d'office sur la Village Square (G-16), en cases relatives à son coin
   * haut-gauche.
   */
  startingBuildings: readonly { buildingId: string; x: number; y: number; rotation: Rotation }[]
  /** PV de base des deux royaumes : `first` en manche 1, puis `perRound` de plus, jusqu'à `max`. */
  kingdomHp: { first: number; perRound: number; max: number }
  lives: number
  winsToWin: number
  /** Chariots de bâtiments dans la caravane (GDD §7 : 5). */
  shopSize: number
  /**
   * Chariots de parcelles, dans l'ordre : chance d'apparaître et parcelle neutre (sans bonus) ou
   * non. Une parcelle épinglée occupe le premier emplacement libre.
   */
  plotOffers: readonly { chance: number; neutral: boolean }[]
  /** Parcelles sans bonus, tirées dans les emplacements `neutral`. */
  neutralPlots: readonly string[]
  /** Chance que chaque offre tirée soit à moitié prix, arrondi au Sceau supérieur (G-21). */
  saleChance: number
  /** Le bastion (G-23), second mode : les PV perdus le restent d'une vague à l'autre. */
  bastion: {
    waves: number
    /** Un boss (royaume d'élite, connu dès le départ) toutes les `bossEvery` vagues. */
    bossEvery: number
    /** Le royaume tombe à 0 : avec 2 vies, une seule chute est permise. */
    lives: number
    /** Part des PV rendue par « Réparer », en plus du repos. */
    repair: number
    /** Part des PV rendue après une vague, puis après un boss. */
    rest: number
    bossRest: number
    /** Part des PV avec laquelle on repart après une chute. */
    lastStand: number
    /** Sceaux du choix « Prendre des Sceaux » entre deux vagues. */
    seals: number
    /** Écart entre la vague et la manche dont vient l'adversaire (hors boss). */
    foeShift: number
  }
  /**
   * Chance qu'une caravane apporte un ingrédient qui complète une recette commencée (G-22) :
   * parmi plus de 60 bâtiments, il passerait sinon trop rarement.
   */
  recipeOfferChance: number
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
  /**
   * Événements aléatoires (G-18, Légende « Fréquence ») : chance au début de la boutique d'une
   * manche non élite, à partir de cette manche, jamais deux manches de suite.
   */
  eventChance: number
  eventFromRound: number
  /** Poids de rareté par manche (la dernière ligne vaut pour les manches suivantes). */
  rarityWeights: readonly Record<Rarity, number>[]
}

export const RUN_RULES: RunRules = {
  bastion: {
    waves: 10,
    bossEvery: 5,
    lives: 2,
    repair: 0.45,
    rest: 0.2,
    bossRest: 0.5,
    lastStand: 0.5,
    seals: 6,
    foeShift: -2,
  },
  startingSeals: 10,
  // Ferme et Lumber Camp sur la rangée du haut de la Village Square 3×3 : 6 cases restent libres.
  startingBuildings: [
    { buildingId: 'B01', x: 0, y: 0, rotation: 0 },
    { buildingId: 'B71', x: 2, y: 0, rotation: 0 },
  ],
  kingdomHp: { first: 40, perRound: 10, max: 100 },
  lives: 5,
  winsToWin: 10,
  shopSize: 5,
  // Une parcelle neutre toujours, une autre une fois sur deux (simulation du 07/12, G-19).
  plotOffers: [
    { chance: 1, neutral: true },
    { chance: 0.5, neutral: false },
  ],
  neutralPlots: ['P01', 'P19', 'P20', 'P21', 'P22'],
  saleChance: 0.1,
  recipeOfferChance: 0.5,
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
  eliteBudgetFactor: 1.15,
  relicChoices: 3,
  legendaryFromRound: 6,
  eventChance: 0.35,
  eventFromRound: 2,
  rarityWeights: [
    { common: 80, rare: 20, epic: 0, legendary: 0 },
    { common: 70, rare: 27, epic: 3, legendary: 0 },
    { common: 60, rare: 32, epic: 8, legendary: 0 },
    { common: 50, rare: 35, epic: 13, legendary: 2 },
    { common: 45, rare: 35, epic: 16, legendary: 4 },
    { common: 40, rare: 35, epic: 19, legendary: 6 },
  ],
}

/** PV de base de chaque royaume à cette manche (G-20). */
export function kingdomHp(rules: RunRules, round: number): number {
  const { first, perRound, max } = rules.kingdomHp
  return Math.min(max, first + perRound * (round - 1))
}

/** Revenu de fin de manche (avant reliques). */
export function income(rules: RunRules, round: number, won: boolean): number {
  return (
    rules.incomeBase +
    Math.min(rules.incomeRoundCap, rules.incomePerRound * round) +
    (won ? rules.winBonus : 0)
  )
}
