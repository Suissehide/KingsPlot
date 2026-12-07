/** Plateau, chariots et blocs de bâtiment (game/). */
export const game = {
  levelShort: (level: number) => `Niv. ${level}`,
  cell: (x: number, y: number) => `Case ${x}-${y}`,
  cellWithBuilding: (name: string, x: number, y: number) => `${name}, case ${x}-${y}, retirer`,
  boardCell: (x: number, y: number, onPlot: boolean) =>
    `Case ${x}-${y}${onPlot ? '' : ', hors parcelle'}`,
  missing: (resources: string) => `Manque de ${resources}`,
  yourDomain: 'Ton domaine',
  kingdom: 'Royaume',
  footprintTitle: (n: number, w: number, h: number) =>
    `Occupe ${n} case${n > 1 ? 's' : ''} (${w}×${h})`,
  footprintLabel: (n: number, w: number, h: number) =>
    `${n} case${n > 1 ? 's' : ''}, ${w} sur ${h}`,
  wagonLabel: (name: string, price: number, sold: boolean, short: boolean) =>
    `${name}, ${price} Sceaux${sold ? ', vendu' : short ? ', trop cher' : ''}`,
  pinned: 'Épinglé',
  sale: 'Solde',
  sold: 'Vendu',
}

/** Panneau « Ta ville » de la construction. */
export const cityStats = {
  title: 'Ton royaume',
  hpHint: 'Points de vie du royaume au début du combat',
  armorHint: 'Armure donnée au début du combat',
  dpsHint:
    'Dégâts moyens par seconde, précision et critiques comprises, sans manque de ressources ni Armure adverse',
  dps: 'Dégâts par seconde',
  showDetail: 'Détail',
  hideDetail: 'Replier',
  dpsShort: 'dégâts / s',
  dpsUnit: (attackers: number) => `dégâts/s · ${attackers} attaquant${attackers > 1 ? 's' : ''}`,
  room: (buildings: number, used: number, room: number) =>
    `${buildings} bâtiment${buildings > 1 ? 's' : ''} · ${used} cases sur ${room}`,
  resources: 'Ressources',
  resource: 'Ressource',
  start: 'départ',
  startHint: 'Stock au début du combat',
  net: 'par s',
  netHint: 'Production moins consommation, par seconde',
  resourceHint: (name: string, produced: string, consumed: string) =>
    `${name} : +${produced}/s produits, −${consumed}/s consommés`,
  shortage: (name: string, seconds: number) => `${name} à sec après ${seconds} s de combat`,
  shortageHint:
    'Estimation au débit moyen : la consommation se fait à chaque frappe, l’instant réel peut varier d’une ou deux secondes',
}

/** Lecture d'un combat. */
export const combat = {
  relics: 'Reliques',
  resources: 'Ressources',
  log: 'Journal',
  logEmpty: 'Les bâtiments se mettent en place…',
  pause: 'Pause',
  replay: 'Revoir',
  play: 'Lecture',
  speed: (s: number) => `Vitesse ×${s}`,
  skip: 'Passer',
  miss: 'Raté',
  ahead: "Tu prends l'avantage",
  behind: "L'adversaire prend l'avantage",
  even: 'Forces égales',
  won: 'Victoire',
  lost: 'Défaite',
  draw: 'Égalité',
  balance: (self: number, foe: number) =>
    `Rapport de force : ton royaume à ${self} % de ses PV, l'adversaire à ${foe} %`,
}

/** Bac à sable de combat (/sandbox). */
export const sandbox = {
  all: (n: number) => `Tous (${n})`,
  needBuildings: 'Pose au moins un bâtiment dans chaque domaine.',
  buildings: 'Bâtiments',
  hintBefore: 'Choisis un bâtiment puis une case. ',
  hintAfter: (degrees: number) =>
    ` pour pivoter (${degrees}°), clic sur un bâtiment posé pour le retirer.`,
  faction: 'Faction',
  previewHint: 'Clic pour poser · R pour pivoter',
  combat: 'Combat',
  factionOf: (side: 'A' | 'B') => `Faction de ${side === 'A' ? 'ton royaume' : "l'adversaire"}`,
  seed: 'Seed',
  mirror: 'Copier mon royaume',
  clear: 'Tout vider',
  fight: 'Combattre',
  draw: 'Égalité',
  victory: 'Victoire',
  defeat: 'Le royaume est tombé',
  timeout: '(temps écoulé)',
  edit: 'Modifier les royaumes',
  scrub: 'Position dans le combat',
}

/** Actions refusées par le moteur (RunError) et la méta. */
export const errors = {
  notEnoughSeals: 'Pas assez de Sceaux.',
  soldOut: 'Ce chariot est vide.',
  outOfBounds: 'Le bâtiment dépasse du domaine.',
  notOnPlot: 'On ne construit que sur une parcelle.',
  overlap: 'Une case est déjà occupée.',
  reserveFull: 'La Réserve royale est pleine.',
  cannotMerge: 'Fusion impossible : il faut le même bâtiment, au même niveau (3 au plus).',
  unknown: 'Action impossible.',
  plotNotEmpty: 'Une parcelle occupée ne pivote pas et ne se vend pas.',
  plotLocked: 'La Place du village ne se vend pas.',
  wrongPhase: 'Pas maintenant.',
  notEnoughLives: 'Pas avec une seule vie : ce serait la fin de la run.',
  nothingToLose: 'Aucun bâtiment à céder (les bâtiments de départ ne comptent pas).',
  cannotLevelUp: 'Aucun bâtiment ne peut monter de niveau.',
  renown: 'Pas assez de Renommée.',
  fragments: 'Pas assez de fragments.',
  max: 'Déjà au maximum.',
  badSave: 'Sauvegarde illisible.',
}

/** Fiche d'une pièce (survol). */
export const preview = {
  buyPrice: 'Prix',
  sellPrice: 'Revente',
  effect: 'Effet',
  bonuses: 'Bonus de position',
  areas: {
    adjacent: 'Cases voisines',
    radius: 'Dans un rayon',
    row: 'Même ligne',
    column: 'Même colonne',
    above: 'Juste au-dessus',
    grid: 'Toute la grille',
    edge: 'Bord du domaine',
    bottomRow: 'Rangée du bas',
  },
  damage: 'Dégâts',
  cooldown: 'Recharge',
  accuracy: 'Précision',
  crit: 'Critique',
  percent: (n: number) => `${n} %`,
  card: (name: string) => `Fiche : ${name}`,
  produces: 'Produit',
  consumes: 'Consomme',
  perHit: 'par frappe',
  heal: 'Soin',
  maxHp: 'PV max',
  accuracyHint: (vigilance: string, smoke: string) =>
    `Chance de toucher : +${vigilance} par Vigilance, −${smoke} par Fumée.`,
  critHint: (multiplier: string) => `Chance qu'une frappe fasse ×${multiplier} dégâts.`,
  production: 'Production',
  consumption: 'Consommation',
  perSecond: 'par seconde',
  plot: 'Parcelle',
  cells: (n: number) => `${n} case${n > 1 ? 's' : ''}`,
  plotNote:
    "Pour l'instant, une parcelle donne de la place à construire ; son effet n'est pas encore appliqué en combat.",
}
