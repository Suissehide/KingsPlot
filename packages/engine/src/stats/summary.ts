import type { CombatRules } from '../rules.js'
import { RESOURCES, type Resource } from '../types.js'
import type { ActiveStats, KingdomSetup } from './stats.js'

/**
 * Bilan d'un royaume hors combat, pour l'écran de construction : ce que la ville vaut sur le
 * papier avant d'affronter qui que ce soit. Valeurs théoriques : les manques de ressources, les
 * statuts et l'adversaire ne sont pas pris en compte.
 */
export interface KingdomSummary {
  maxHp: number
  /** Armure donnée au début du combat. */
  startArmor: number
  /** Dégâts moyens par seconde de tous les bâtiments Actifs (précision et critique comprises). */
  damagePerSecond: number
  /** Bâtiments qui frappent. */
  attackers: number
  /** Par ressource : stock au début du combat, production et consommation par seconde. */
  resources: Record<Resource, { start: number; produced: number; consumed: number }>
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

/** Dégâts moyens par seconde d'un bâtiment Actif, sans statut ni Armure en face. */
export function averageDps(stats: ActiveStats, rules: CombatRules): number {
  const atk = stats.attack
  if (atk === null || stats.cooldownMs <= 0) return 0
  const base = (atk.damageMin + atk.damageMax) / 2 + atk.damageFlat
  const multiplier = 1 + atk.damagePct + (atk.magic ? atk.magicDamagePct : 0)
  const accuracy = atk.magic ? 1 : clamp01(atk.accuracy)
  const canCrit = !atk.magic || atk.magicCanCrit
  const crit = canCrit ? clamp01(atk.critChance) : 0
  const critFactor = 1 + crit * (rules.critMultiplier + atk.critMultiplierBonus - 1)
  return (Math.max(0, base) * multiplier * accuracy * critFactor) / (stats.cooldownMs / 1000)
}

export function summarizeKingdom(setup: KingdomSetup, rules: CombatRules): KingdomSummary {
  const resources = Object.fromEntries(
    RESOURCES.map((r) => [
      r,
      {
        start: rules.startingStock[r],
        produced: setup.production[r] + rules.baseRegen[r],
        consumed: 0,
      },
    ]),
  ) as KingdomSummary['resources']
  let startArmor = 0
  for (const { action } of setup.combatStart) {
    if (action.type === 'gainArmor') startArmor += action.amount
    else if (action.type === 'gainResource') resources[action.resource].start += action.amount
  }
  let damagePerSecond = 0
  let attackers = 0
  for (const a of setup.actives) {
    const seconds = a.cooldownMs / 1000
    for (const c of a.costs) if (seconds > 0) resources[c.resource].consumed += c.amount / seconds
    if (a.attack !== null) {
      attackers += 1
      damagePerSecond += averageDps(a, rules)
    }
  }
  return { maxHp: setup.maxHp, startArmor, damagePerSecond, attackers, resources }
}
