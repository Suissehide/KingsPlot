import type { Effect, EffectLibrary, Selector } from './types.js'

/**
 * « Tours » des textes d'effet : le tableur n'a pas de tag Tour, on les reconnaît à leur nom
 * (… Tower). À remplacer par un tag si l'équilibrage en ajoute un.
 */
export const TOWERS = [
  'B10',
  'B13',
  'B16',
  'B28',
  'B66',
  'B70',
  'B75',
  'B110',
  'E04',
  'E05',
  'E11',
] as const

const GROVE = 'B57'
const GRAVEYARD = 'B64'
const FARM = 'B01'
const HOUSE = 'B03'
const MINE = 'B05'
const RAMPART = 'B18'
const RANGER_OUTPOST = 'B59'

const adjacent = (filter: Omit<Selector, 'area'> = {}): Selector => ({
  area: 'adjacent',
  ...filter,
})
const grid = (filter: Omit<Selector, 'area'> = {}): Selector => ({ area: 'grid', ...filter })
const morale = (amount: number): Effect & { kind: 'combatStart' } => ({
  kind: 'combatStart',
  action: { type: 'applyStatus', status: 'morale', amount, target: 'self' },
})

/**
 * Bibliothèque d'effets (D-04) : traduction de la colonne « Effet » du tableur.
 * Un bâtiment sans effet propre (attaque de base, soin simple…) est déclaré avec `[]`.
 * Un bâtiment absent de la bibliothèque n'est pas encore pris en charge par le moteur.
 *
 * Les 113 bâtiments et les 14 évolutions du tableur sont couverts. Les effets de run (reroll gratuit, coût en
 * Sceaux, corruption de cases) ne jouent pas en combat : ils sont notés « hors combat ». La
 * croissance des Bosquets est dans `run/run.ts` (`growGroves`). Les choix d'interprétation sont
 * listés dans `packages/engine/README.md`.
 */
export const EFFECTS: EffectLibrary = {
  // Farm — « Produit de la nourriture pendant le combat. » (production fixe du tableur)
  B01: [],
  // House — « +5 PV max ; +3 PV max par bâtiment Habitat adjacent. » (+5 = colonne PV max)
  B03: [{ kind: 'maxHp', value: 3, per: adjacent({ tag: 'housing' }) }],
  // Well — « Soigne 3 PV. »
  B04: [],
  // Mine — « +0,2 Pierre/s de plus si sur un bord. »
  B05: [{ kind: 'production', resource: 'stone', perSecond: 0.2, when: 'onEdge' }],
  // Archery Tower — « +1 dégât si sur un bord. »
  B10: [{ kind: 'selfMod', mod: { stat: 'damageFlat', value: 1 }, when: 'onEdge' }],
  // Barracks — « Attaque de base de l'infanterie. »
  B11: [],
  // Blacksmith — « Forge : +2 Armure ; Militaires adjacents : +2 dégâts. »
  B12: [
    {
      kind: 'aura',
      target: { area: 'adjacent', tag: 'military' },
      mod: { stat: 'damageFlat', value: 2 },
    },
  ],
  // Stable — « Charge de cavalerie ; Militaires adjacents : −15 % de cooldown. »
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
  // Rampart — « Début de combat : +18 Armure ; +4 si entièrement sur un bord. » (+18 = colonne Armure)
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
  // Belfry — « Début de combat : +3 Moral global, +1 par Chapelle de la grille ; +6 PV max. »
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
  // Bone Pit — « Applique 3 Peste. »
  B67: [
    {
      kind: 'onTrigger',
      action: { type: 'applyStatus', status: 'plague', amount: 3, target: 'enemy' },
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
  // Raiders' Camp — « Vole 1 Or à l'ennemi à chaque frappe. »
  B108: [{ kind: 'onHit', action: { type: 'stealResource', resource: 'gold', amount: 1 } }],
  // ── Jalon M4 : le reste du tableur ─────────────────────────────────────────

  // Windmill — « Produit de la nourriture ; Fermes adjacentes : production +50 %. »
  B02: [
    {
      kind: 'aura',
      target: adjacent({ buildingId: FARM }),
      mod: { stat: 'productionPct', value: 0.5 },
    },
  ],
  // Granary — « Stock max de Nourriture +10 ; +0,2 Nourriture/s par Ferme adjacente. »
  B06: [
    { kind: 'maxStock', resource: 'food', value: 10 },
    { kind: 'production', resource: 'food', perSecond: 0.2, per: adjacent({ buildingId: FARM }) },
  ],
  // Market — « +0,1 Or/s par Maison dans un rayon de 1 (max 4). »
  B07: [
    {
      kind: 'production',
      resource: 'gold',
      perSecond: 0.1,
      per: { area: 'radius', radius: 1, buildingId: HOUSE },
      max: 4,
    },
  ],
  // Tavern — « Soigne 3 PV ; début de combat : +2 Moral aux Militaires dans un rayon de 2. »
  // Le Moral est un statut du royaume : +2 s'il y a au moins un Militaire dans le rayon.
  B08: [{ ...morale(2), per: { area: 'radius', radius: 2, tag: 'military' }, max: 1 }],
  // Treasury — « Stock max d'Or +20 ; toutes les 5 s : +1 Or et +10 % de l'Or stocké. »
  B09: [
    { kind: 'maxStock', resource: 'gold', value: 20 },
    { kind: 'onTrigger', action: { type: 'gainResource', resource: 'gold', amount: 1 } },
    { kind: 'onTrigger', action: { type: 'gainResourcePct', resource: 'gold', pct: 0.1 } },
  ],
  // Watchtower — « Attaque ; Tours de la même colonne : +10 % de précision et −10 % de cooldown. »
  B13: [
    {
      kind: 'aura',
      target: { area: 'sameColumn', buildingIds: TOWERS },
      mod: { stat: 'accuracy', value: 0.1 },
    },
    {
      kind: 'aura',
      target: { area: 'sameColumn', buildingIds: TOWERS },
      mod: { stat: 'cooldownPct', value: -0.1 },
    },
  ],
  // Moat — « Chaque attaque ennemie −1 dégât ; Siège ennemi −50 %. »
  B19: [
    { kind: 'kingdom', mod: { stat: 'incomingDamageFlat', value: 1 } },
    { kind: 'kingdom', mod: { stat: 'statusResist', status: 'siege', value: 0.5 } },
  ],
  // Gatehouse — « +3 Armure ; +2 de plus si adjacente à un Rempart. » (+3 = colonne Armure)
  B20: [
    {
      kind: 'onTrigger',
      action: { type: 'gainArmor', amount: 2 },
      per: adjacent({ buildingId: RAMPART }),
      max: 1,
    },
  ],
  // Infirmary — « Soigne 3 PV ; soins reçus +25 % ; Peste ennemie −50 %. »
  B23: [
    { kind: 'kingdom', mod: { stat: 'healingPct', value: 0.25 } },
    { kind: 'kingdom', mod: { stat: 'statusResist', status: 'plague', value: 0.5 } },
  ],
  // Reliquary — « Soigne 2 PV ; début de combat : +1 Moral par bâtiment Sacré de la grille. »
  B24: [{ ...morale(1), per: grid({ tag: 'holy' }) }],
  // Cathedral — « Soigne 10 PV et retire 1 statut négatif ; Sacrés adjacents −20 % de cooldown. »
  B25: [
    { kind: 'onTrigger', action: { type: 'cleanse', status: 'negative', charges: 'all' } },
    { kind: 'aura', target: adjacent({ tag: 'holy' }), mod: { stat: 'cooldownPct', value: -0.2 } },
  ],
  // Alchemist Lab — « Applique 2 Peste ; 25 % de chance d'appliquer aussi 2 Fumée. »
  B26: [
    {
      kind: 'onTrigger',
      action: { type: 'applyStatus', status: 'plague', amount: 2, target: 'enemy' },
    },
    {
      kind: 'onTrigger',
      action: {
        type: 'chance',
        p: 0.25,
        success: [{ type: 'applyStatus', status: 'smoke', amount: 2, target: 'enemy' }],
      },
    },
  ],
  // Library — « Dégâts magiques ; Arcanes dans un rayon de 1 : −20 % de cooldown. »
  B27: [
    { kind: 'damageType', magic: true },
    {
      kind: 'aura',
      target: { area: 'radius', radius: 1, tag: 'arcane' },
      mod: { stat: 'cooldownPct', value: -0.2 },
    },
  ],
  // Obelisk — « Début de combat : +8 Armure ; double l'effet passif du bâtiment situé juste au-dessus. »
  B29: [{ kind: 'echo', target: { area: 'above' } }],
  // Rune Circle — « Dégâts magiques ; déclenche immédiatement tous les bâtiments adjacents. »
  B30: [
    { kind: 'damageType', magic: true },
    { kind: 'onTrigger', action: { type: 'triggerBuildings', target: adjacent() } },
  ],
  // Bakery — « Maisons adjacentes : +3 PV max. »
  B31: [{ kind: 'maxHp', value: 3, per: adjacent({ buildingId: HOUSE }) }],
  // Dovecote — « Début de combat : +2 Vigilance ; Tours dans un rayon de 2 : +5 % de critique. »
  B33: [
    {
      kind: 'combatStart',
      action: { type: 'applyStatus', status: 'vigilance', amount: 2, target: 'self' },
    },
    {
      kind: 'aura',
      target: { area: 'radius', radius: 2, buildingIds: TOWERS },
      mod: { stat: 'critChance', value: 0.05 },
    },
  ],
  // Training Grounds — « Recrues : attaque ; Militaires dans un rayon de 1 : +10 % de précision et +15 % de dégâts. »
  B35: [
    {
      kind: 'aura',
      target: { area: 'radius', radius: 1, tag: 'military' },
      mod: { stat: 'accuracy', value: 0.1 },
    },
    {
      kind: 'aura',
      target: { area: 'radius', radius: 1, tag: 'military' },
      mod: { stat: 'damagePct', value: 0.15 },
    },
  ],
  // Jousting Lists — « +1 Moral global à chaque frappe. »
  B36: [
    { kind: 'onHit', action: { type: 'applyStatus', status: 'morale', amount: 1, target: 'self' } },
  ],
  // Observatory — « Début de combat : +3 Vigilance ; dégâts magiques +25 % ; vos attaques ignorent la Fumée. »
  B37: [
    {
      kind: 'combatStart',
      action: { type: 'applyStatus', status: 'vigilance', amount: 3, target: 'self' },
    },
    { kind: 'aura', target: grid(), mod: { stat: 'magicDamagePct', value: 0.25 } },
    { kind: 'aura', target: grid(), mod: { stat: 'ignoreSmoke', value: 1 } },
  ],
  // Herbalist — « Soigne 2 PV et retire 1 Peste. »
  B38: [{ kind: 'onTrigger', action: { type: 'cleanse', status: 'plague', charges: 1 } }],
  // Prison — « Début de combat : applique 3 Siège et 2 Fumée à l'ennemi. »
  B39: [
    {
      kind: 'combatStart',
      action: { type: 'applyStatus', status: 'siege', amount: 3, target: 'enemy' },
    },
    {
      kind: 'combatStart',
      action: { type: 'applyStatus', status: 'smoke', amount: 2, target: 'enemy' },
    },
  ],
  // Siege Workshop — « Engins de siège : attaque ; bâtiments Siège adjacents : +50 % de dégâts. »
  B40: [
    { kind: 'aura', target: adjacent({ tag: 'siege' }), mod: { stat: 'damagePct', value: 0.5 } },
  ],
  // Trading Post — « +0,1 Or/s par bâtiment Commerce de la grille (max 5). »
  B41: [
    {
      kind: 'production',
      resource: 'gold',
      perSecond: 0.1,
      per: grid({ tag: 'commerce' }),
      max: 5,
    },
  ],
  // Castle — « +40 PV max ; toutes les 8 s : +10 Armure ; Défenses adjacentes −20 % de cooldown. »
  B42: [
    {
      kind: 'aura',
      target: adjacent({ tag: 'defense' }),
      mod: { stat: 'cooldownPct', value: -0.2 },
    },
  ],
  // Town Hall — « +0,1 Or/s par tag différent présent sur la grille (max 6). »
  B43: [{ kind: 'production', resource: 'gold', perSecond: 0.1, perDistinctTag: true, max: 6 }],
  // Knights' Hall — « +1 Armure à chaque frappe. »
  B44: [{ kind: 'onHit', action: { type: 'gainArmor', amount: 1 } }],
  // Herald's Stand — « Toutes les 4 s : +1 Moral global ; début de combat : +2 Moral aux Militaires de la même ligne. »
  B45: [
    {
      kind: 'onTrigger',
      action: { type: 'applyStatus', status: 'morale', amount: 1, target: 'self' },
    },
    { ...morale(2), per: { area: 'sameRow', tag: 'military' }, max: 1 },
  ],
  // Royal Guardhouse — « +2 Armure à chaque frappe. »
  B46: [{ kind: 'onHit', action: { type: 'gainArmor', amount: 2 } }],
  // Royal Market Hall — « Le premier reroll de chaque manche est gratuit. » (hors combat)
  B47: [],
  // Courthouse — « Toutes les 6 s : +2 Armure et retire 1 statut négatif. »
  B48: [{ kind: 'onTrigger', action: { type: 'cleanse', status: 'negative', charges: 'all' } }],
  // Royal Palace — « Début de combat : +1 Moral par tag différent de la grille (max 6) ; +30 PV max. »
  B49: [{ ...morale(1), perDistinctTag: true, max: 6 }],
  // Mine Gallery — « +8 PV max ; +0,2 Or/s et +0,2 Pierre/s de plus sur la rangée du bas. »
  B50: [
    { kind: 'production', resource: 'gold', perSecond: 0.2, when: 'onBottomRow' },
    { kind: 'production', resource: 'stone', perSecond: 0.2, when: 'onBottomRow' },
  ],
  // Great Forge — « Toutes les 5 s : +5 Armure ; Militaires dans un rayon de 1 : +2 dégâts, +1 par Mine adjacente. »
  B51: [
    {
      kind: 'aura',
      target: { area: 'radius', radius: 1, tag: 'military' },
      mod: { stat: 'damageFlat', value: 2 },
    },
    {
      kind: 'aura',
      target: { area: 'radius', radius: 1, tag: 'military' },
      mod: { stat: 'damageFlat', value: 1 },
      per: adjacent({ buildingId: MINE }),
    },
  ],
  // Dwarven Brewery — « Soigne 3 PV ; début de combat : +1 Moral aux Militaires adjacents. »
  B53: [{ ...morale(1), per: adjacent({ tag: 'military' }), max: 1 }],
  // Hall of Ancestors — « Toutes les 6 s : +8 Armure, +2 par bâtiment posé sur la rangée du bas. »
  B54: [
    {
      kind: 'onTrigger',
      action: { type: 'gainArmor', amount: 2 },
      per: grid({ where: 'onBottomRow' }),
    },
  ],
  // Foundry — « Toutes les 3 s : convertit 1 Pierre en 3 Or. » (2 Pierre = coût du tableur)
  B55: [{ kind: 'onTrigger', action: { type: 'gainResource', resource: 'gold', amount: 3 } }],
  // Rune Wall — « Début de combat : +20 Armure ; l'Armure bloque aussi les dégâts magiques. »
  B56: [{ kind: 'kingdom', mod: { stat: 'armorBlocksMagic', value: 1 } }],
  // Grove — « Grandit d'une case par manche, sur place (max 4) ; bâtiments adjacents −2 % de
  // cooldown par case. » Croissance : `growGroves`.
  B57: [
    { kind: 'aura', target: adjacent(), mod: { stat: 'cooldownPct', value: -0.02 }, bySize: true },
  ],
  // Heart Tree — « Soigne 4 PV, +1 par case de Bosquet adjacente. »
  B58: [
    {
      kind: 'onTrigger',
      action: { type: 'heal', amount: 1 },
      per: adjacent({ buildingId: GROVE }),
      perCell: true,
    },
  ],
  // Ranger Outpost — « +10 % de critique par Bosquet adjacent. »
  B59: [
    {
      kind: 'selfMod',
      mod: { stat: 'critChance', value: 0.1 },
      per: adjacent({ buildingId: GROVE }),
    },
  ],
  // Moon Spring — « Soigne 3 PV ; les Bosquets adjacents grandissent deux fois plus vite. » (hors combat)
  B60: [],
  // Druid Circle — « Dégâts magiques ; applique 1 Peste à chaque frappe. »
  B61: [
    { kind: 'damageType', magic: true },
    {
      kind: 'onHit',
      action: { type: 'applyStatus', status: 'plague', amount: 1, target: 'enemy' },
    },
  ],
  // Bowyer — « Attaque ; Postes de rôdeurs adjacents : −20 % de cooldown. »
  B62: [
    {
      kind: 'aura',
      target: adjacent({ buildingId: RANGER_OUTPOST }),
      mod: { stat: 'cooldownPct', value: -0.2 },
    },
  ],
  // Spirit Sanctuary — « Soigne 4 PV ; +15 PV max ; début de combat : +2 PV max par case de Bosquet de la grille. »
  B63: [{ kind: 'maxHp', value: 2, per: grid({ buildingId: GROVE }), perCell: true }],
  // Graveyard — « Applique 1 Peste ; corrompt les cases vides adjacentes. » (corruption hors combat)
  B64: [
    {
      kind: 'onTrigger',
      action: { type: 'applyStatus', status: 'plague', amount: 1, target: 'enemy' },
    },
  ],
  // Ossuary — « +1 dégât par Cimetière de la grille. »
  B65: [
    {
      kind: 'selfMod',
      mod: { stat: 'damageFlat', value: 1 },
      per: grid({ buildingId: GRAVEYARD }),
    },
  ],
  // Lich Tower — « Dégâts magiques ; vole autant de PV que les dégâts infligés. Dévore 1
  // Nourriture à chaque frappe. »
  B66: [
    { kind: 'damageType', magic: true },
    { kind: 'onHit', action: { type: 'lifesteal', pct: 1 } },
    { kind: 'onHit', action: { type: 'gainResource', resource: 'food', amount: -1 } },
  ],
  // Blood Altar — « Sacrifie 2 PV : applique 1 Peste ; le prochain Militaire adjacent inflige +8 dégâts. »
  B68: [
    { kind: 'onTrigger', action: { type: 'sacrifice', amount: 2 } },
    {
      kind: 'onTrigger',
      action: { type: 'applyStatus', status: 'plague', amount: 1, target: 'enemy' },
    },
    {
      kind: 'onTrigger',
      action: { type: 'empower', target: adjacent({ tag: 'military' }), amount: 8 },
    },
  ],
  // Crypt — « Toutes les 6 s : +6 Armure, +1 par Cimetière de la grille. »
  B69: [
    {
      kind: 'onTrigger',
      action: { type: 'gainArmor', amount: 1 },
      per: grid({ buildingId: GRAVEYARD }),
    },
  ],
  // Bone Tower — « Applique 1 Peste à chaque frappe. »
  B70: [
    {
      kind: 'onHit',
      action: { type: 'applyStatus', status: 'plague', amount: 1, target: 'enemy' },
    },
  ],
  // Lumber Camp — « +0,1 Bois/s de plus par case de Bosquet adjacente. »
  B71: [
    {
      kind: 'production',
      resource: 'wood',
      perSecond: 0.1,
      per: adjacent({ buildingId: GROVE }),
      perCell: true,
    },
  ],
  // Stonemason's Yard — « Début de combat : +4 Armure, +4 par Défense adjacente (max +12). »
  B72: [
    { kind: 'combatStart', action: { type: 'gainArmor', amount: 4 } },
    {
      kind: 'combatStart',
      action: { type: 'gainArmor', amount: 4 },
      per: adjacent({ tag: 'defense' }),
      max: 3,
    },
  ],
  // Warehouse — « Stock max de Bois et de Pierre +15 ; début de combat : +3 Bois et +3 Pierre. »
  B73: [
    { kind: 'maxStock', resource: 'wood', value: 15 },
    { kind: 'maxStock', resource: 'stone', value: 15 },
    { kind: 'combatStart', action: { type: 'gainResource', resource: 'wood', amount: 3 } },
    { kind: 'combatStart', action: { type: 'gainResource', resource: 'stone', amount: 3 } },
  ],
  // Militia Post — « Attaque de base ; +1 dégât par Maison adjacente. »
  B74: [
    {
      kind: 'selfMod',
      mod: { stat: 'damageFlat', value: 1 },
      per: adjacent({ buildingId: HOUSE }),
    },
  ],
  // Crossbow Tower — « Sur critique : applique 2 Fumée. »
  B75: [
    {
      kind: 'onCrit',
      action: { type: 'applyStatus', status: 'smoke', amount: 2, target: 'enemy' },
    },
  ],
  // Fletcher — « Attaque ; Tours adjacentes : +10 % de critique. »
  B76: [
    {
      kind: 'aura',
      target: adjacent({ buildingIds: TOWERS }),
      mod: { stat: 'critChance', value: 0.1 },
    },
  ],
  // Trebuchet Yard — « Applique 3 Siège à chaque frappe ; si l'attaque rate, récupère 50 % de
  // son cooldown. »
  B79: [
    { kind: 'onHit', action: { type: 'applyStatus', status: 'siege', amount: 3, target: 'enemy' } },
    { kind: 'onMiss', action: { type: 'refundCooldown', fraction: 0.5 } },
  ],
  // Archery Range — « Attaque ; quand un Militaire adjacent rate : sa prochaine attaque gagne +20 % de précision. »
  B80: [
    {
      kind: 'aura',
      target: adjacent({ tag: 'military' }),
      mod: { stat: 'missAccuracy', value: 0.2 },
    },
  ],
  // Assassins' Guild — « Attaque ; les critiques des Militaires adjacents infligent ×2,5 au lieu de ×2. »
  B81: [
    {
      kind: 'aura',
      target: adjacent({ tag: 'military' }),
      mod: { stat: 'critMultiplier', value: 0.5 },
    },
  ],
  // Gambler's Den — « +5 % de critique global ; toutes les 4 s : 50 % de chance de +3 Or, sinon −1 Or. »
  B82: [
    { kind: 'aura', target: grid(), mod: { stat: 'critChance', value: 0.05 } },
    {
      kind: 'onTrigger',
      action: {
        type: 'chance',
        p: 0.5,
        success: [{ type: 'gainResource', resource: 'gold', amount: 3 }],
        failure: [{ type: 'gainResource', resource: 'gold', amount: -1 }],
      },
    },
  ],
  // Royal Workshop — « Les bâtiments Couronne adjacents coûtent 1 Sceau de moins. » (hors combat)
  B83: [],
  // Royal Archers — « +5 % de précision par bâtiment Couronne de la grille (max +25 %). »
  B84: [
    {
      kind: 'selfMod',
      mod: { stat: 'accuracy', value: 0.05 },
      per: grid({ faction: 'crown' }),
      max: 5,
    },
  ],
  // Royal Lancers — « La première frappe du combat est un critique garanti. »
  B85: [{ kind: 'firstHitCrits' }],
  // Dwarven Quarry — « Début de combat : +8 Armure si sur la rangée du bas. »
  B86: [{ kind: 'combatStart', action: { type: 'gainArmor', amount: 8 }, when: 'onBottomRow' }],
  // Thunder Cannon — « Ignore l'Armure ; sur critique, étourdit l'ennemi 0,5 s. »
  B87: [
    { kind: 'damageType', ignoreArmor: true },
    { kind: 'onCrit', action: { type: 'stun', ms: 500 } },
  ],
  // Treehouse — « +0,15 Bois/s de plus par Bosquet adjacent (max 3). »
  B88: [
    {
      kind: 'production',
      resource: 'wood',
      perSecond: 0.15,
      per: adjacent({ buildingId: GROVE }),
      max: 3,
    },
  ],
  // Sentinel Tree — « Précision 100 % si adjacent à un Bosquet ; +1 Vigilance à chaque frappe. »
  B89: [
    {
      kind: 'selfMod',
      mod: { stat: 'accuracy', value: 1 },
      per: adjacent({ buildingId: GROVE }),
      max: 1,
    },
    {
      kind: 'onHit',
      action: { type: 'applyStatus', status: 'vigilance', amount: 1, target: 'self' },
    },
  ],
  // Bone Quarry — « +0,15 Pierre/s de plus par Cimetière de la grille (max 3). »
  B90: [
    {
      kind: 'production',
      resource: 'stone',
      perSecond: 0.15,
      per: grid({ buildingId: GRAVEYARD }),
      max: 3,
    },
  ],
  // Wraith Spire — « Applique 1 Fumée à chaque frappe ; +10 % de critique contre un ennemi sous Peste. »
  B91: [
    { kind: 'onHit', action: { type: 'applyStatus', status: 'smoke', amount: 1, target: 'enemy' } },
    { kind: 'critVsStatus', status: 'plague', value: 0.1 },
  ],
  // Royal Mint — « Bâtiments adjacents : −1 Or de coût par déclenchement. »
  B92: [
    {
      kind: 'aura',
      target: adjacent(),
      mod: { stat: 'costReduction', resource: 'gold', value: 1 },
    },
  ],
  // Royal Arsenal — « +4 Armure ; Militaires Couronne de la grille : +10 % de précision ; stock max de Bois +10. »
  B93: [
    {
      kind: 'aura',
      target: grid({ tag: 'military', faction: 'crown' }),
      mod: { stat: 'accuracy', value: 0.1 },
    },
    { kind: 'maxStock', resource: 'wood', value: 10 },
  ],
  // Paladin Chapter — « Soigne 3 PV à chaque frappe. » (colonne Soin)
  B94: [],
  // Ale Cellar — « Militaires adjacents : −1 Nourriture par frappe (minimum 1) ; +6 PV max. »
  B95: [
    {
      kind: 'aura',
      target: adjacent({ tag: 'military' }),
      mod: { stat: 'costReduction', resource: 'food', value: 1, min: 1 },
    },
  ],
  // Runesmith — « +3 Armure ; Rune Battery et Thunder Cannon adjacents : +20 % de critique. »
  B96: [
    {
      kind: 'aura',
      target: adjacent({ buildingIds: ['B52', 'B87'] }),
      mod: { stat: 'critChance', value: 0.2 },
    },
  ],
  // Mountain Gate — « Début de combat : +15 Armure, +5 par bâtiment posé sur la rangée du bas (max +25). »
  B97: [
    {
      kind: 'combatStart',
      action: { type: 'gainArmor', amount: 5 },
      per: grid({ where: 'onBottomRow' }),
      max: 5,
    },
  ],
  // Gold Vein Shaft — « Doit être sur la rangée du bas ; −0,1 Or/s par bâtiment adjacent non Nain. »
  B98: [
    { kind: 'requires', when: 'onBottomRow' },
    {
      kind: 'production',
      resource: 'gold',
      perSecond: -0.1,
      per: adjacent({ notFaction: 'dwarves' }),
    },
  ],
  // Silverleaf Archers — « Sur critique : tire immédiatement une seconde flèche (une fois par déclenchement). »
  B99: [{ kind: 'onCrit', action: { type: 'extraAttack' } }],
  // Ancient Treant — « +6 Armure à chaque frappe ; +2 dégâts par case de Bosquet adjacente. » (+6 = colonne Armure)
  B100: [
    {
      kind: 'selfMod',
      mod: { stat: 'damageFlat', value: 2 },
      per: adjacent({ buildingId: GROVE }),
      perCell: true,
    },
  ],
  // Elven Gardens — « Bosquets adjacents : +1 case de taille max. » (hors combat)
  B101: [],
  // Starlight Spire — « Dégâts magiques ; Arcanes et Nature dans un rayon de 1 : +15 % de critique ;
  // leurs dégâts magiques peuvent critiquer. »
  B102: [
    { kind: 'damageType', magic: true },
    {
      kind: 'aura',
      target: { area: 'radius', radius: 1, anyTag: ['arcane', 'nature'] },
      mod: { stat: 'critChance', value: 0.15 },
    },
    {
      kind: 'aura',
      target: { area: 'radius', radius: 1, anyTag: ['arcane', 'nature'] },
      mod: { stat: 'magicCanCrit', value: 1 },
    },
  ],
  // Charnel House — « +8 PV max ; +0,1 Pierre/s de plus par Cimetière adjacent. »
  B103: [
    {
      kind: 'production',
      resource: 'stone',
      perSecond: 0.1,
      per: adjacent({ buildingId: GRAVEYARD }),
    },
  ],
  // Ghoul Pit — « Ne mange pas ; vole 1 Nourriture à l'ennemi à chaque frappe. »
  B104: [{ kind: 'onHit', action: { type: 'stealResource', resource: 'food', amount: 1 } }],
  // Necromancer's Spire — « Dégâts magiques ; applique 3 Peste ; +1 dégât par charge de Peste sur l'ennemi. »
  B105: [
    { kind: 'damageType', magic: true },
    {
      kind: 'onTrigger',
      action: { type: 'applyStatus', status: 'plague', amount: 3, target: 'enemy' },
    },
    { kind: 'damagePerEnemyStatus', status: 'plague', value: 1 },
  ],
  // Toll Bridge — « +0,1 Or/s par bâtiment de la même ligne (max 6). »
  B106: [
    { kind: 'production', resource: 'gold', perSecond: 0.1, per: { area: 'sameRow' }, max: 6 },
  ],
  // Charcoal Kiln — « Convertit 2 Bois en 2 Or et applique 2 Brûlure à l'ennemi. » (2 Bois = coût)
  B107: [
    { kind: 'onTrigger', action: { type: 'gainResource', resource: 'gold', amount: 2 } },
    {
      kind: 'onTrigger',
      action: { type: 'applyStatus', status: 'burn', amount: 2, target: 'enemy' },
    },
  ],
  // Supply Depot — « Bâtiments adjacents à deux ressources : ne paient que la plus chère. »
  B109: [{ kind: 'aura', target: adjacent(), mod: { stat: 'payHighestOnly', value: 1 } }],
  // Siege Tower — « Applique 2 Siège ; ignore 50 % de l'Armure. »
  B110: [
    {
      kind: 'onTrigger',
      action: { type: 'applyStatus', status: 'siege', amount: 2, target: 'enemy' },
    },
    { kind: 'damageType', armorPierce: 0.5 },
  ],
  // Pikemen Square — « Quand l'ennemi réussit un critique : +3 Armure. »
  B111: [{ kind: 'onEnemyCrit', action: { type: 'gainArmor', amount: 3 } }],
  // Apothecary — « Soigne 5 PV et retire 1 Brûlure. »
  B112: [{ kind: 'onTrigger', action: { type: 'cleanse', status: 'burn', charges: 1 } }],
  // Grand Bazaar — « +0,2 Or/s ; toutes les 8 s : échange 3 de votre ressource la plus abondante contre 3 de la plus rare. »
  B113: [
    { kind: 'production', resource: 'gold', perSecond: 0.2 },
    { kind: 'onTrigger', action: { type: 'exchange', amount: 3 } },
  ],
  // ── Évolutions (recettes, G-22) ─────────────────────────────────────────────

  // Farming Estate — « +1 Nourriture/s. » (production fixe du tableur)
  E01: [],
  // Holy Fountain — « Toutes les 4 s : soigne 5 PV ; Habitats adjacents +3 PV max. »
  E02: [{ kind: 'maxHp', value: 3, per: adjacent({ tag: 'housing' }) }],
  // Merchant Guild — « +0,1 Or/s par Commerce ou Habitat dans un rayon de 1 ; début de combat :
  // +1 Moral global. »
  E03: [
    {
      kind: 'production',
      resource: 'gold',
      perSecond: 0.1,
      per: { area: 'radius', radius: 1, anyTag: ['commerce', 'housing'] },
    },
    morale(1),
  ],
  // Arbalest Tower — « Toutes les 2 s : 7 dégâts, ignore 2 Armure. » Le moteur ignore une part de
  // l'Armure, pas un nombre fixe : 2 dégâts sur 7, soit 30 %.
  E04: [{ kind: 'damageType', armorPierce: 0.3 }],
  // Arcane Tower — « Toutes les 3 s : 10 dégâts magiques + 1 Brûlure. »
  E05: [
    { kind: 'damageType', magic: true },
    { kind: 'onHit', action: { type: 'applyStatus', status: 'burn', amount: 1, target: 'enemy' } },
  ],
  // Cavalry Barracks — « Toutes les 2,5 s : 7 dégâts ; une attaque sur trois frappe deux fois. »
  E06: [
    { kind: 'onHit', action: { type: 'chance', p: 1 / 3, success: [{ type: 'extraAttack' }] } },
  ],
  // War Citadel — « Toutes les 6 s : 25 dégâts + 3 Brûlure. »
  E07: [
    { kind: 'onHit', action: { type: 'applyStatus', status: 'burn', amount: 3, target: 'enemy' } },
  ],
  // Great Wall — « Début de combat : +14 Armure ; toutes les 4 s : +3 Armure. »
  E08: [{ kind: 'combatStart', action: { type: 'gainArmor', amount: 14 } }],
  // Plague Doctor's House — « Toutes les 5 s : soigne 4 PV et applique 1 Peste. »
  E09: [
    {
      kind: 'onTrigger',
      action: { type: 'applyStatus', status: 'plague', amount: 1, target: 'enemy' },
    },
  ],
  // Academy — « Arcanes dans un rayon de 2 : −20 % de cooldown ; toutes les 4 s : 6 dégâts
  // magiques. »
  E10: [
    { kind: 'damageType', magic: true },
    {
      kind: 'aura',
      target: { area: 'radius', radius: 2, tag: 'arcane' },
      mod: { stat: 'cooldownPct', value: -0.2 },
    },
  ],
  // Signal Tower — « Toutes les 2 s : 5 dégâts ; Tours dans un rayon de 2 : −10 % de cooldown. »
  E11: [
    {
      kind: 'aura',
      target: { area: 'radius', radius: 2, buildingIds: TOWERS },
      mod: { stat: 'cooldownPct', value: -0.1 },
    },
  ],
  // Artisan Quarter — « +10 PV max ; +0,4 Nourriture/s. » (stats du tableur)
  E12: [],
  // Miner's Forge — « Militaires adjacents : +3 dégâts ; +0,2 Or/s. »
  E13: [
    {
      kind: 'aura',
      target: adjacent({ tag: 'military' }),
      mod: { stat: 'damageFlat', value: 3 },
    },
  ],
  // Abbey — « Toutes les 5 s : soigne 6 PV ; début de combat : +2 Moral global. »
  E14: [morale(2)],
}

export function isSupported(buildingId: string, library: EffectLibrary = EFFECTS): boolean {
  return Object.hasOwn(library, buildingId)
}
