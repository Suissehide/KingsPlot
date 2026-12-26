/** Menu principal. */
export const menu = {
  tagline: 'Bâtis ton royaume case par case. Il se bat tout seul.',
  mainMenu: 'Menu principal',
  newRun: 'Nouvelle run',
  continue: 'Continuer',
  kingdom: 'Royaume',
  codex: 'Codex',
  options: 'Options',
  status: (round: number, wins: number, lives: number) =>
    `Manche ${round} en cours · ${wins} victoire${wins > 1 ? 's' : ''} · ${lives} vie${lives > 1 ? 's' : ''}`,
  lastKingdom: 'Dernier royaume',
  yourLastKingdom: 'Ton dernier royaume',
  emptyDomain: 'Un domaine vide',
  firstKingdom: "Ton premier royaume t'attend.",
  sandbox: 'Bac à sable de combat',
  designSystem: "Composants d'interface",
}

/** Choix du royaume. */
export const chooseKingdom = {
  title: 'Choisis ton royaume',
  kingdom: 'Royaume',
  missingRenown: (n: number) =>
    `Il vous manque ${n} Renommée. Elle se gagne à la fin de chaque run.`,
  unlock: 'Débloquer',
  start: 'Départ',
  lives: 'Vies',
  plot: (name: string) => `Parcelle ${name}`,
  winsToWin: 'Victoires pour gagner',
  stock: 'Stock de combat',
  replaceRun: 'Remplacer la run',
  launchRun: 'Lancer la run',
  replaceWarning: "Une run est en cours : la lancer l'abandonne. Clique encore pour confirmer.",
}

/** Méta-progression : collection et bonus permanents. */
export const kingdom = {
  tabs: { collection: 'Collection', bonus: 'Bonus permanents', codex: 'Codex' },
  menu: 'Menu',
  title: 'Mon royaume',
  sections: 'Sections du royaume',
  allFactions: 'Toutes',
  filter: 'Royaume',
  owned: (owned: number, total: number, ready: number) =>
    `${owned} / ${total} · ${ready} amélioration${ready > 1 ? 's' : ''} prête${ready > 1 ? 's' : ''}`,
  level: (level: number) => `Niveau ${level}`,
  locked: 'Verrouillé',
  maxLevel: 'Niveau maximal atteint.',
  fragments: (have: number, need: number, bonus: number) =>
    `Fragments : ${have} / ${need}. Chaque niveau ajoute ${bonus} % aux stats.`,
  upgrade: (cost: number) => `Améliorer · ${cost} Renommée`,
  buyHint: "Ce bâtiment s'achète avec de la Renommée, ou sort d'un coffre de fin de run.",
  unlock: (cost: number) => `Débloquer · ${cost} Renommée`,
  unlockKingdom: (faction: string) => `Débloque le royaume ${faction} pour l'obtenir.`,
  bonuses: {
    seals: { label: 'Sceaux de départ', perRank: (n: number) => `+${n} Sceau par rang` },
    lives: { label: 'Vie supplémentaire', perRank: (n: number) => `+${n} vie par rang` },
    reserve: {
      label: 'Place de Réserve royale',
      perRank: (n: number) => `+${n} place par rang`,
    },
    food: { label: 'Nourriture de départ', perRank: (n: number) => `+${n} Nourriture par rang` },
    gold: { label: 'Or de départ', perRank: (n: number) => `+${n} Or par rang` },
    wood: { label: 'Bois de départ', perRank: (n: number) => `+${n} Bois par rang` },
    stone: { label: 'Pierre de départ', perRank: (n: number) => `+${n} Pierre par rang` },
  },
  rank: (rank: number, ranks: number) => `Rang ${rank} sur ${ranks}`,
  maximum: 'Maximum',
}

/** Codex : règles du combat expliquées au joueur. */
export const codex = {
  statusesTitle: 'Statuts',
  statuses: {
    burn: (damage: number, decay: number) =>
      `${damage} dégât par seconde et par charge ; perd une charge toutes les ${decay} s.`,
    plague: (pct: number) => `−${pct} % de soins reçus par charge.`,
    siege: (pct: number, max: number) =>
      `+${pct} % aux temps de recharge ennemis par charge (${max} au plus).`,
    morale: (pct: number, decay: number) =>
      `+${pct} % de dégâts par charge ; perd une charge toutes les ${decay} s.`,
    vigilance: (pct: number) => `+${pct} % de précision par charge.`,
    smoke: (pct: number) => `−${pct} % de précision par charge.`,
    fervor: (pct: number) => `+${pct} % de vitesse de déclenchement par charge.`,
  },
  triggersTitle: 'Déclencheurs',
  triggers: {
    active: 'Agit à chaque fin de recharge : frappe, tir, sort.',
    production: 'Produit des ressources à chaque fin de recharge.',
    passive: 'Bonus permanent, sans recharge.',
    combatStart: 'Agit une fois, au début du combat.',
    roundEnd: 'Agit après le combat, entre deux manches.',
  },
  resourcesTitle: 'Ressources',
  resources: {
    food: 'Endurance : les militaires en consomment à chaque frappe.',
    gold: 'Mana : magie, mercenaires, gros bâtiments.',
    wood: 'Munitions : tirs et engins de siège.',
    stone: 'Défense : Armure active et réparations.',
  },
  stock: (start: number, max: number) => `Départ : ${start}, maximum ${max}.`,
  placementTitle: 'Placement',
  placement: [
    'On ne construit que sur une parcelle ; la Place du village est déjà posée.',
    "Les parcelles s'achètent au chariot, pivotent et se vendent tant qu'elles sont vides.",
    'Trois exemplaires du même bâtiment au même niveau fusionnent (niveau 3 au plus).',
    'Les effets « adjacent » comptent les quatre cases voisines du bâtiment.',
    'Un Bosquet posé grandit d’une case par manche, sans prendre de place (×4 au plus).',
    'Quand un combat traîne, tout s’embrase : la Brûlure monte sur les deux royaumes.',
  ],
  relicsTitle: 'Reliques',
  soon: 'Pas encore en jeu',
}

/** Run en cours et menu pause. */
export const run = {
  pause: 'Pause',
  ending: 'Fin de la run…',
  toBattle: 'Au combat',
  round: (round: number) => `Manche ${round}`,
  resume: 'Reprendre',
  quit: 'Quitter vers le menu',
  confirmAbandon: 'Confirmer l’abandon',
  abandon: 'Abandonner la run',
  abandonNote: 'La run sera perdue ; tu gardes la Renommée de tes victoires.',
  savedNote: 'La run est sauvegardée à chaque action.',
}

/** Résultat d'une manche. */
export const roundResult = {
  triumph: 'Royaume triomphant',
  fallen: 'Le royaume est tombé',
  draw: 'Égalité',
  victory: 'Victoire',
  defeat: 'Défaite',
  subtitle: (round: number, elite: boolean, opponent: string) =>
    `Manche ${round}, ${elite ? "combat d'élite contre" : 'contre'} ${opponent}`,
  seals: (n: number) => `+${n} Sceaux`,
  income: 'revenu de fin de manche',
  wins: (wins: number, of: number) => `${wins} victoire${wins > 1 ? 's' : ''} sur ${of}`,
  lives: (lives: number, of: number) => `${lives} vie${lives > 1 ? 's' : ''} sur ${of}`,
  lifeLost: 'une vie perdue',
  noLifeLost: 'aucune vie perdue',
  relicChoice: 'Choix de relique',
  chooseRelic: 'Choisis une relique',
  ownedRelics: 'Tes reliques',
  skip: 'Ne rien prendre',
  summary: 'Voir le bilan',
  next: 'Manche suivante',
}

/** Bilan de fin de run. */
export const runEnd = {
  fallenLine: (round: number) => `Tes murs ont cédé à la manche ${round}.`,
  triumphLine: (wins: number) => `${wins} victoires : ton royaume tient bon.`,
  renown: (n: number) => `+${n} Renommée`,
  renownDetail: 'selon le nombre de victoires',
  summary: 'Bilan de la run',
  wins: (n: number) => `victoire${n > 1 ? 's' : ''}`,
  livesLost: (n: number) => `vie${n > 1 ? 's' : ''} perdue${n > 1 ? 's' : ''}`,
  rounds: 'manches',
  damage: 'Dégâts infligés',
  noDamage: 'Aucun dégât infligé.',
  finalKingdom: 'Royaume final',
  yourFinalKingdom: 'Ton royaume final',
  chest: 'Coffre',
  unlocked: 'Nouveau bâtiment débloqué',
  noFragments: 'Pas de fragments : il faut au moins une victoire.',
  fragmentsOf: (name: string) => `Fragments ${name}`,
  fragmentsGained: (name: string, n: number, have: number, need: number) =>
    `${name} : +${n} fragment${n > 1 ? 's' : ''}, ${have} sur ${need} pour le niveau suivant`,
  fragmentsHint: 'Les fragments font monter le niveau permanent des bâtiments, dans Royaume.',
  playAgain: 'Rejouer',
}

/** Options. */
export const options = {
  saveFileName: 'kingsplot-sauvegarde.json',
  language: 'Langue',
  languageLabel: "Langue de l'interface",
  sound: 'Son',
  mute: 'Couper le son',
  muted: 'Coupé',
  volume: 'Volume du son',
  master: 'Général',
  music: 'Musique',
  effects: 'Effets',
  noSound:
    "Tous les bruitages sont créés par le jeu. Il n'y a pas encore de musique : son réglage est gardé pour plus tard.",
  game: 'Jeu',
  combatSpeed: 'Vitesse de combat',
  damageNumbers: 'Chiffres de dégâts',
  placementHints: 'Aide au placement',
  placementHintsHint: 'Surligne les destinations pendant le glisser',
  confirmSell: 'Confirmer avant de vendre',
  display: 'Affichage',
  reducedMotion: 'Réduire les animations',
  reducedMotionHint: 'Combat sans tremblements ni chiffres qui flottent',
  shortcuts: 'Raccourcis',
  shortcutList: [
    ['R', 'Pivoter la pièce tenue'],
    ['Échap', 'Lâcher la pièce / pause'],
    ['Espace', 'Pause du combat'],
    ['F', 'Accélérer le combat'],
    ['C', 'Combattre'],
  ] as [string, string][],
  save: 'Sauvegarde',
  saveHint:
    'La partie est gardée dans ce navigateur. Exporte-la pour la garder ailleurs ou la passer sur un autre appareil.',
  export: 'Exporter',
  import: 'Importer',
  imported: 'Sauvegarde importée.',
}

/** Textes communs. */
export const common = {
  loading: 'Chargement…',
}

/** Construction (boutique). */
export const shop = {
  wins: 'Victoires',
  nextOpponent: 'Prochain adversaire',
  elite: 'Élite',
  incomeTitle: (win: number, loss: number) =>
    `Après le combat : +${win} Sceaux en cas de victoire, +${loss} sinon`,
  sealsInHand: 'Sceaux en caisse',
  treasury: 'Trésor',
  income: (loss: number, win: number) => `+${loss} à +${win} après le combat`,
  reserve: 'Réserve royale',
  emptySlot: 'Emplacement libre',
  kingdomRelics: 'Reliques du royaume',
  inHand: 'en main',
  rotate: (degrees: number) => `pivoter (${degrees}°)`,
  escKey: 'Échap',
  drop: 'lâcher',
  hint: 'Glisse un chariot sur une parcelle, ou clique pour prendre puis pour poser.',
  caravan: 'Caravane',
  unpin: 'Retirer la réservation',
  pin: (cost: number) => `Réserver (${cost} Sceau)`,
  pinnedTitle: 'Réservé pour la manche suivante',
  pinTitle: (cost: number) => `Réserver : ${cost} Sceau`,
  sell: 'Vendre',
  sellConfirm: 'Vendre ?',
  yes: 'Oui',
  no: 'Non',
  buyback: (pct: number) => `Rachat · ${pct} %`,
  reroll: 'Nouvelle caravane',
}

/** Événement aléatoire au début de la boutique (G-18). */
export const event = {
  title: 'Événement',
  round: (round: number) => `Manche ${round}, avant la caravane`,
  choices: 'Choix',
  confirm: 'Valider ce choix',
  pickTarget: 'Quel bâtiment doit monter de niveau ?',
  level: (level: number) => `niveau ${level}`,
  back: 'Retour',
  relicTitle: 'Une relique à choisir',
  continue: 'Vers la caravane',
  lucky: 'La chance vous sourit.',
  unlucky: 'La chance tourne mal.',
  gained: (names: string) => `Obtenu : ${names}.`,
  lost: (names: string) => `Perdu : ${names}.`,
  levelled: (names: string) => `Niveau supérieur : ${names}.`,
  done: "C'est réglé.",
  gift: 'Offert',
  freeRerolls: (n: number) => `${n} relance${n > 1 ? 's' : ''} gratuite${n > 1 ? 's' : ''}`,
  scout: "Rapport d'éclaireur",
  scoutDetail: (name: string, count: number) =>
    `${name} : ${count} bâtiment${count > 1 ? 's' : ''}`,
  forcedElite: 'Le combat de cette manche est une élite.',
  /** Ce que fait chaque proposition, lu dans ses codes d'effet. */
  terms: {
    costs: 'Tu paies',
    gains: 'Tu reçois',
    risks: 'Tu risques',
    nothing: 'Rien ne change.',
    chance: (p: number) =>
      p === 0.5 ? 'Une chance sur deux' : `${Math.round(p * 100)} % de chances`,
    success: 'Si ça réussit',
    failure: 'Sinon',
    seals: (n: number) => `${n} Sceau${n > 1 ? 'x' : ''}`,
    lives: (n: number) => `${n} vie${n > 1 ? 's' : ''}`,
    building: (rarity: string) => `Un bâtiment ${rarity} au hasard`,
    buildingRarity: { common: 'commun', rare: 'rare', epic: 'épique', legendary: 'légendaire' },
    toReserve: 'Placé dans ta réserve',
    toCaravan: 'Offert dans la caravane, ta réserve est pleine',
    plot: (rarity: string) => `Une parcelle ${rarity} au hasard`,
    plotRarity: { common: 'commune', rare: 'rare', epic: 'épique', legendary: 'légendaire' },
    plotWhere: 'Offerte dans la caravane',
    relic: (n: number) => `Une relique à choisir parmi ${n}`,
    levelUpRandom: "Un de tes bâtiments monte d'un niveau",
    levelUpChoose: "Le bâtiment de ton choix monte d'un niveau",
    random: 'Tiré au hasard',
    modifier: 'Un équipement pour un de tes bâtiments',
    loseBuilding: 'Ton bâtiment le moins cher',
    resource: (amount: string, resource: string) => `${amount} ${resource} au début du combat`,
    status: (status: string, n: number) => `${status} ${n} sur ton royaume`,
    maxHp: (amount: string) => `${amount} PV maximum`,
    drain: (resources: string) => `Stocks de ${resources} vidés`,
    combatStart: 'Au début du combat',
    nextCombat: 'Au prochain combat',
    nextCombats: (n: number) => `Pendant les ${n} prochains combats`,
    reveal: 'Le rapport des éclaireurs sur ton prochain adversaire',
    revealDetail: 'Son nom et son nombre de bâtiments',
    discount: (n: number, faction: string) =>
      `Bâtiments ${faction} : −${n} Sceau${n > 1 ? 'x' : ''}`,
    discountFactions: {
      neutral: 'neutres',
      crown: 'de la Couronne',
      dwarves: 'des Nains',
      elves: 'des Elfes',
      necropolis: 'de la Nécropole',
    },
    discountDetail: 'Dans la caravane de cette manche',
    grove: (n: number) => `+${n} case${n > 1 ? 's' : ''} pour tes Bosquets`,
    freeRerolls: (n: number) =>
      `${n} nouvelle${n > 1 ? 's' : ''} caravane${n > 1 ? 's' : ''} gratuite${n > 1 ? 's' : ''}`,
    elite: 'Le combat de cette manche devient une élite',
    eliteDetail: 'Un adversaire plus fort ; une relique si tu gagnes',
  },
}

/** Le bastion (G-23) et le choix du mode. */
export const bastion = {
  mode: 'Mode de jeu',
  modes: {
    classic: {
      name: 'Campagne',
      pitch: 'Gagne 10 combats avant de perdre toutes tes vies.',
    },
    bastion: {
      name: 'Le bastion',
      pitch:
        'Tiens 10 vagues. Les PV perdus ne reviennent pas tous, et une seule chute est permise.',
    },
  },
  round: (round: number) => `Vague ${round}`,
  goal: 'Vagues à tenir',
  hp: 'PV du bastion',
  boss: 'Boss',
  incoming: 'La vague qui arrive',
  bossNow: 'Le boss est là',
  bossAt: (round: number) => `Boss de la vague ${round}`,
  subtitle: (round: number, boss: boolean, opponent: string) =>
    `Vague ${round}, ${boss ? 'boss' : 'contre'} ${opponent}`,
  waves: (n: number, of: number) =>
    `${n} vague${n > 1 ? 's' : ''} repoussée${n > 1 ? 's' : ''} sur ${of}`,
  camp: 'Avant la prochaine vague',
  holds: (percent: number) =>
    `Le bastion tient à ${percent} %. Tu n'as le temps que pour une chose.`,
  lastChance: 'La prochaine chute sera la dernière.',
  repair: (percent: number) => `Réparer jusqu'à ${percent} %`,
  relic: 'Chercher une relique',
  seals: (n: number) => `Prendre ${n} Sceaux`,
  next: 'Vague suivante',
  triumphLine: (wins: number) => `${wins} vagues repoussées : le bastion tient bon.`,
  fallenLine: (round: number) => `Le bastion est tombé à la vague ${round}.`,
  status: (round: number, wins: number, lives: number) =>
    `Bastion en cours : vague ${round}, ${wins} repoussée${wins > 1 ? 's' : ''}, ${lives > 1 ? 'une chute permise' : 'dernière chance'}`,
}
