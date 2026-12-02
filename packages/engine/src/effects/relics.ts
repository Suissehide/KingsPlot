import type { GlobalEffect } from './types.js'

/**
 * Reliques (onglet Reliques du tableur). `combat` : effets globaux appliqués au royaume en
 * combat. `run` : effet géré par la run (`run/`). Une relique absente de cette table n'est pas
 * encore prise en charge et n'est pas proposée en récompense.
 */
export interface RelicEffect {
  combat?: readonly GlobalEffect[]
  run?: RunRelic
}

export type RunRelic =
  | 'sealAfterCombat'
  | 'freeFirstReroll'
  | 'commonDiscount'
  | 'extraShopSlot'
  | 'rebirth'
  | 'luckyRarity'
  | 'earlyLegendaries'

export const RELICS: Readonly<Record<string, RelicEffect>> = {
  // Leather Purse — « +1 Sceau après chaque combat. »
  R01: { run: 'sealAfterCombat' },
  // Loaded Die — « Le premier reroll de chaque manche est gratuit. »
  R02: { run: 'freeFirstReroll' },
  // Crown of Thorns — « +15 % de dégâts ; −15 PV max. »
  R03: {
    combat: [
      { kind: 'aura', target: { area: 'grid' }, mod: { stat: 'damagePct', value: 0.15 } },
      { kind: 'maxHp', value: -15 },
    ],
  },
  // Builder's Seal — « Les bâtiments Communs coûtent 1 Sceau de moins. »
  R04: { run: 'commonDiscount' },
  // War Horn — « Début de combat : +3 Moral global. »
  R07: {
    combat: [
      {
        kind: 'combatStart',
        action: { type: 'applyStatus', status: 'morale', amount: 3, target: 'self' },
      },
    ],
  },
  // Ancient Grimoire — « Les Arcanes ont −15 % de cooldown. »
  R08: {
    combat: [
      {
        kind: 'aura',
        target: { area: 'grid', tag: 'arcane' },
        mod: { stat: 'cooldownPct', value: -0.15 },
      },
    ],
  },
  // Blessed Chalice — « Les soins sont augmentés de 20 %. »
  R09: { combat: [{ kind: 'kingdom', mod: { stat: 'healingPct', value: 0.2 } }] },
  // Family Shield — « Début de combat : +15 Armure. »
  R10: { combat: [{ kind: 'combatStart', action: { type: 'gainArmor', amount: 15 } }] },
  // Plague Vial — « Début de combat : applique 3 Peste à l'ennemi. »
  R12: {
    combat: [
      {
        kind: 'combatStart',
        action: { type: 'applyStatus', status: 'plague', amount: 3, target: 'enemy' },
      },
    ],
  },
  // Reaper's Scythe — « Les Fermes produisent +50 %. »
  R13: {
    combat: [
      {
        kind: 'aura',
        target: { area: 'grid', buildingId: 'B01' },
        mod: { stat: 'productionPct', value: 0.5 },
      },
    ],
  },
  // Treasury Key — « Début de combat : +5 Or ; stock max d'Or +10. »
  R14: {
    combat: [
      { kind: 'combatStart', action: { type: 'gainResource', resource: 'gold', amount: 5 } },
      { kind: 'maxStock', resource: 'gold', value: 10 },
    ],
  },
  // Hourglass — « Le combat commence avec tous les cooldowns à moitié chargés. »
  R16: { combat: [{ kind: 'kingdom', mod: { stat: 'startCharge', value: 0.5 } }] },
  // King's Standard — « Les Militaires ont +1 dégât. »
  R17: {
    combat: [
      {
        kind: 'aura',
        target: { area: 'grid', tag: 'military' },
        mod: { stat: 'damageFlat', value: 1 },
      },
    ],
  },
  // Bottomless Bag — « La boutique propose 1 bâtiment de plus. »
  R21: { run: 'extraShopSlot' },
  // Amulet of Rebirth — « Une fois par run, une défaite ne coûte pas de vie. »
  R23: { run: 'rebirth' },
  // Lucky Horseshoe — « +10 % de chances de voir des bâtiments de rareté supérieure en boutique. »
  R24: { run: 'luckyRarity' },
  // Miniature Trebuchet — « Les bâtiments Siège ont −20 % de cooldown. »
  R25: {
    combat: [
      {
        kind: 'aura',
        target: { area: 'grid', tag: 'siege' },
        mod: { stat: 'cooldownPct', value: -0.2 },
      },
    ],
  },
  // Blood Pact — « +25 % de dégâts ; vos soins sont réduits de 50 %. »
  R27: {
    combat: [
      { kind: 'aura', target: { area: 'grid' }, mod: { stat: 'damagePct', value: 0.25 } },
      { kind: 'kingdom', mod: { stat: 'healingPct', value: -0.5 } },
    ],
  },
  // Communal Granary — « Régénération de base de Nourriture +0,3/s. »
  R29: { combat: [{ kind: 'production', resource: 'food', perSecond: 0.3 }] },
  // Founder's Crown — « Les bâtiments Légendaires apparaissent en boutique dès la manche 5. »
  R30: { run: 'earlyLegendaries' },
  // Quartermaster's Ledger — « Les Militaires consomment 1 Nourriture de moins (minimum 1). »
  R31: {
    combat: [
      {
        kind: 'aura',
        target: { area: 'grid', tag: 'military' },
        mod: { stat: 'costReduction', resource: 'food', value: 1, min: 1 },
      },
    ],
  },
  // Supply Wagon — « Début de combat : +3 de chaque ressource. »
  R32: {
    combat: (['food', 'gold', 'wood', 'stone'] as const).map((resource) => ({
      kind: 'combatStart' as const,
      action: { type: 'gainResource' as const, resource, amount: 3 },
    })),
  },
  // Saboteur's Kit — « Début de combat : l'ennemi perd 4 Bois et 4 Pierre. »
  R33: {
    combat: [
      { kind: 'combatStart', action: { type: 'drainResource', resource: 'wood', amount: 4 } },
      { kind: 'combatStart', action: { type: 'drainResource', resource: 'stone', amount: 4 } },
    ],
  },
}

/** Effets de combat d'une liste de reliques. */
export function relicCombatEffects(ids: readonly string[]): GlobalEffect[] {
  return ids.flatMap((id) => RELICS[id]?.combat ?? [])
}

export function relicSupported(id: string): boolean {
  return Object.hasOwn(RELICS, id)
}
