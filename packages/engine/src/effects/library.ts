import type { EffectLibrary } from './types.js'

/**
 * Bibliothèque d'effets (D-04) : traduction de la colonne « Effet » du tableur.
 * Un bâtiment sans effet propre (attaque de base, soin simple…) est déclaré avec `[]`.
 * Un bâtiment absent de la bibliothèque n'est pas encore pris en charge par le moteur.
 *
 * Jalon M1 : 22 bâtiments représentatifs (attaque, production, aura, statut, soin, Armure,
 * coût en deux ressources, vol). Les 91 autres arrivent au jalon M4.
 */
export const EFFECTS: EffectLibrary = {
  // Farm — « Produit de la nourriture pendant le combat. » (production fixe du tableur)
  B01: [],
  // House — « +5 PV max ; +3 PV max par autre Maison adjacente. » (+5 = colonne PV max)
  B03: [{ kind: 'maxHp', value: 3, per: { area: 'adjacent', buildingId: 'B03' } }],
  // Well — « Soigne 3 PV. »
  B04: [],
  // Mine — « +0,2 Pierre/s de plus si sur un bord. »
  B05: [{ kind: 'production', resource: 'stone', perSecond: 0.2, when: 'onEdge' }],
  // Archery Tower — « +1 dégât si sur un bord. »
  B10: [{ kind: 'selfMod', mod: { stat: 'damageFlat', value: 1 }, when: 'onEdge' }],
  // Barracks — « Attaque de base de l'infanterie. »
  B11: [],
  // Blacksmith — « Militaires adjacents : +2 dégâts. »
  B12: [
    {
      kind: 'aura',
      target: { area: 'adjacent', tag: 'military' },
      mod: { stat: 'damageFlat', value: 2 },
    },
  ],
  // Stable — « Militaires adjacents : −15 % de cooldown. »
  B14: [
    {
      kind: 'aura',
      target: { area: 'adjacent', tag: 'military' },
      mod: { stat: 'cooldownPct', value: -0.15 },
    },
  ],
  // Mercenary Camp — « Ne mange pas : se paie en Or. » (coût du tableur)
  B15: [],
  // Ballista Tower — « Applique 1 Siège à chaque frappe. »
  B16: [
    { kind: 'onHit', action: { type: 'applyStatus', status: 'siege', amount: 1, target: 'enemy' } },
  ],
  // Bastion — « Applique 2 Brûlure à chaque frappe. »
  B17: [
    { kind: 'onHit', action: { type: 'applyStatus', status: 'burn', amount: 2, target: 'enemy' } },
  ],
  // Rampart — « Début de combat : +8 Armure ; +4 si entièrement sur un bord. » (+8 = colonne Armure)
  B18: [{ kind: 'combatStart', action: { type: 'gainArmor', amount: 4 }, when: 'fullyOnEdge' }],
  // Keep — « +20 PV max ; toutes les 6 s : +6 Armure. »
  B21: [],
  // Chapel — « Soigne 3 PV. »
  B22: [],
  // Wizard Tower — « Dégâts magiques : ignorent l'Armure et ne ratent jamais. »
  B28: [{ kind: 'damageType', magic: true }],
  // Sawmill — « Bâtiments Siège adjacents : −1 Bois par déclenchement. »
  B32: [
    {
      kind: 'aura',
      target: { area: 'adjacent', tag: 'siege' },
      mod: { stat: 'costReduction', resource: 'wood', value: 1 },
    },
  ],
  // Belfry — « Début de combat : +2 Moral global, +1 par Chapelle de la grille. »
  B34: [
    {
      kind: 'combatStart',
      action: { type: 'applyStatus', status: 'morale', amount: 2, target: 'self' },
    },
    {
      kind: 'combatStart',
      action: { type: 'applyStatus', status: 'morale', amount: 1, target: 'self' },
      per: { area: 'grid', buildingId: 'B22' },
    },
  ],
  // Rune Battery — « Ignore l'Armure. »
  B52: [{ kind: 'damageType', ignoreArmor: true }],
  // Bone Pit — « Applique 2 Peste. »
  B67: [
    {
      kind: 'onTrigger',
      action: { type: 'applyStatus', status: 'plague', amount: 2, target: 'enemy' },
    },
  ],
  // Lookout Post — « Début de combat : +3 Vigilance. »
  B77: [
    {
      kind: 'combatStart',
      action: { type: 'applyStatus', status: 'vigilance', amount: 3, target: 'self' },
    },
  ],
  // Smoke Pit — « Applique 2 Fumée à l'ennemi. »
  B78: [
    {
      kind: 'onTrigger',
      action: { type: 'applyStatus', status: 'smoke', amount: 2, target: 'enemy' },
    },
  ],
  // Raiders' Camp — « Vole 2 Or à l'ennemi à chaque frappe. »
  B108: [{ kind: 'onHit', action: { type: 'stealResource', resource: 'gold', amount: 2 } }],
}

export function isSupported(buildingId: string, library: EffectLibrary = EFFECTS): boolean {
  return Object.hasOwn(library, buildingId)
}
