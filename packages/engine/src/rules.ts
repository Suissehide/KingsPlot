import type { Resource } from './types.js'

/**
 * Constantes globales du combat. Les valeurs par défaut reprennent le GDD (§2.4, §2.5) et
 * l'onglet Légende du tableur, qui les donnent en texte ; elles ne sont pas encore compilées
 * par `@kingsplot/data`. Celles marquées « provisoire » sont des questions ouvertes (GDD §9).
 */
export interface CombatRules {
  /** Durée d'un tick, en ms. */
  tickMs: number
  /** PV de base d'un royaume. En run, ils montent avec la manche (`kingdomHp`, G-20). */
  baseHp: number
  /** Durée maximale du combat en secondes (G-14 : 60, à revoir pendant les tests). */
  maxDurationSeconds: number
  /**
   * Embrasement (G-20) : à partir de cette seconde, chaque royaume prend `blazePerSecond`
   * charges de Brûlure par seconde, pour qu'un combat bloqué finisse avant la limite de temps.
   */
  blazeFromSeconds: number
  blazePerSecond: number
  startingStock: Record<Resource, number>
  maxStock: number
  /** Régénération de base, par seconde. */
  baseRegen: Record<Resource, number>
  /** +x de précision par charge de Vigilance. */
  vigilanceAccuracy: number
  /** −x de précision par charge de Fumée. */
  smokeAccuracy: number
  /** +x de dégâts par charge de Moral. */
  moraleDamage: number
  /** Le Moral perd 1 charge toutes les x secondes. */
  moraleDecaySeconds: number
  /** Dégâts par charge de Brûlure et par seconde. */
  burnDamagePerSecond: number
  /** La Brûlure perd 1 charge toutes les x secondes. */
  burnDecaySeconds: number
  /** −x de soins reçus par charge de Peste. */
  plagueHealing: number
  /** +x aux cooldowns ennemis par charge de Siège. */
  siegeCooldown: number
  siegeMaxStacks: number
  /** +x de vitesse de déclenchement par charge de Ferveur. */
  fervorSpeed: number
  critMultiplier: number
  /** Cooldown effectif minimal, en fraction du cooldown de base. */
  minCooldownFactor: number
  /** Bonus de stats par niveau de fusion au-delà du premier (provisoire, GDD §4 : +50 %). */
  levelBonus: number
  /** Bonus de stats par niveau permanent au-delà du premier (GDD §5 : +5 %). */
  permanentLevelBonus: number
  /** Intervalle des événements `snapshot` du journal, en ticks (0 pour les désactiver). */
  snapshotEveryTicks: number
}

export const DEFAULT_RULES: CombatRules = {
  tickMs: 100,
  baseHp: 100,
  maxDurationSeconds: 60,
  blazeFromSeconds: 30,
  blazePerSecond: 2,
  startingStock: { food: 5, gold: 0, wood: 3, stone: 3 },
  maxStock: 20,
  baseRegen: { food: 0.5, gold: 0, wood: 0, stone: 0 },
  vigilanceAccuracy: 0.05,
  smokeAccuracy: 0.05,
  moraleDamage: 0.05,
  moraleDecaySeconds: 3,
  burnDamagePerSecond: 1,
  burnDecaySeconds: 2,
  plagueHealing: 0.1,
  siegeCooldown: 0.05,
  siegeMaxStacks: 10,
  fervorSpeed: 0.02,
  critMultiplier: 2,
  minCooldownFactor: 0.2,
  levelBonus: 0.5,
  permanentLevelBonus: 0.05,
  snapshotEveryTicks: 10,
}
