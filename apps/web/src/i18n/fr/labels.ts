/** Libellés des identifiants du jeu (ressources, factions, statuts…) et journal de combat. */
export const labels = {
  resources: { food: 'Nourriture', gold: 'Or', wood: 'Bois', stone: 'Pierre' },
  factions: {
    neutral: 'Neutre',
    crown: 'Couronne',
    dwarves: 'Nains',
    elves: 'Elfes',
    necropolis: 'Nécropole',
  },
  triggers: {
    active: 'Actif',
    production: 'Production',
    passive: 'Passif',
    combatStart: 'Début de combat',
    roundEnd: 'Fin de manche',
  },
  rarities: { common: 'Commun', rare: 'Rare', epic: 'Épique', legendary: 'Légendaire' },
  statuses: {
    burn: 'Brûlure',
    plague: 'Peste',
    siege: 'Siège',
    morale: 'Moral',
    vigilance: 'Vigilance',
    smoke: 'Fumée',
    fervor: 'Ferveur',
    stun: 'Étourdissement',
  },
  tags: {
    military: 'Militaire',
    defense: 'Défense',
    siege: 'Siège',
    holy: 'Sacré',
    arcane: 'Arcane',
    nature: 'Nature',
    dark: 'Ténèbres',
    economy: 'Économie',
    commerce: 'Commerce',
    food: 'Nourriture',
    housing: 'Habitat',
  },
  relicSources: {
    shop: 'Boutique',
    elite: 'Élite',
    boss: 'Boss',
    event: 'Événement',
    finalBoss: 'Boss final',
  },
  /** Identité des factions (GDD §3), affichée au choix du royaume. */
  factionPitch: {
    crown: "Économie d'Or, Moral, armée régulière.",
    dwarves: 'Rangée du bas, Pierre et Or, canons qui ignorent l’Armure.',
    elves: 'Bosquets qui grandissent, critiques, précision.',
    necropolis: 'Peste, cimetières, vol de ressources, magie.',
  },
  sides: { A: 'Ton royaume', B: 'Adversaire' },
  and: ' et ',
  seals: 'Sceaux',
  armor: 'Armure',
  hp: 'PV',
  /** Journal de combat. */
  log: {
    hit: (who: string, damage: number, crit: boolean, absorbed: number) =>
      `${who} touche : ${damage} PV${crit ? ' (critique)' : ''}${absorbed > 0 ? `, ${absorbed} absorbés par l'Armure` : ''}`,
    miss: (who: string) => `${who} rate sa cible`,
    skipped: (who: string, missing: string) => `${who} manque de ${missing}`,
    heal: (who: string, amount: number) => `${who} soigne ${amount} PV`,
    armor: (who: string, amount: number) => `${who} donne ${amount} d'Armure`,
    status: (status: string, delta: string, side: string, total: number) =>
      `${status} ${delta} sur ${side} (${total})`,
    steal: (who: string, amount: number, resource: string) => `${who} vole ${amount} ${resource}`,
    resource: (who: string, side: string, gain: boolean, amount: number, resource: string) =>
      `${who} : ${side} ${gain ? 'gagne' : 'perd'} ${amount} ${resource}`,
    stun: (who: string, side: string, seconds: number) => `${who} étourdit ${side} ${seconds} s`,
    sacrifice: (who: string, amount: number) => `${who} sacrifie ${amount} PV`,
    burn: (damage: number, side: string) => `Brûlure : ${damage} PV à ${side}`,
    combatEnd: 'Fin du combat',
  },
}
