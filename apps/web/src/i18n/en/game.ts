import type * as fr from '../fr/game'

export const game: typeof fr.game = {
  levelShort: (level) => `Lv. ${level}`,
  cell: (x, y) => `Cell ${x}-${y}`,
  cellWithBuilding: (name, x, y) => `${name}, cell ${x}-${y}, remove`,
  boardCell: (x, y, onPlot) => `Cell ${x}-${y}${onPlot ? '' : ', off plot'}`,
  missing: (resources) => `Out of ${resources}`,
  yourDomain: 'Your domain',
  kingdom: 'Kingdom',
  footprintTitle: (n, w, h) => `Takes ${n} cell${n > 1 ? 's' : ''} (${w}×${h})`,
  footprintLabel: (n, w, h) => `${n} cell${n > 1 ? 's' : ''}, ${w} by ${h}`,
  wagonLabel: (name, price, sold, short) =>
    `${name}, ${price} Seals${sold ? ', sold' : short ? ', too expensive' : ''}`,
  pinned: 'Pinned',
  sale: 'Sale',
  sold: 'Sold',
}

export const cityStats: typeof fr.cityStats = {
  title: 'Your town',
  hpHint: 'Kingdom hit points at the start of combat',
  armorHint: 'Armor gained at the start of combat',
  dpsHint:
    'Average damage per second, including accuracy and crits, assuming no resource shortage and no enemy Armor',
  dps: 'Damage per second',
  dpsUnit: (attackers) => `damage/s · ${attackers} attacker${attackers > 1 ? 's' : ''}`,
  room: (buildings, used, room) =>
    `${buildings} building${buildings > 1 ? 's' : ''} · ${used}/${room} cells`,
  resources: 'Combat resources',
  resource: 'Resource',
  start: 'Start',
  startHint: 'Stock at the start of combat',
  net: 'Net/s',
  netHint: 'Production minus consumption, per second',
  resourceHint: (name, produced, consumed) =>
    `${name}: +${produced}/s produced, −${consumed}/s consumed`,
}

export const combat: typeof fr.combat = {
  relics: 'Relics',
  resources: 'Resources',
  log: 'Log',
  pause: 'Pause',
  replay: 'Replay',
  play: 'Play',
  speed: (s) => `Speed ×${s}`,
  skip: 'Skip',
}

export const sandbox: typeof fr.sandbox = {
  all: (n) => `All (${n})`,
  needBuildings: 'Place at least one building in each domain.',
  buildings: 'Buildings',
  hintBefore: 'Pick a building, then a cell. ',
  hintAfter: (degrees) => ` to rotate (${degrees}°), click a placed building to remove it.`,
  faction: 'Faction',
  previewHint: 'Click to place · R to rotate',
  combat: 'Combat',
  factionOf: (side) => `${side === 'A' ? 'Your kingdom' : "Opponent's"} faction`,
  seed: 'Seed',
  mirror: 'Copy my kingdom',
  clear: 'Clear all',
  fight: 'Fight',
  draw: 'Draw',
  victory: 'Victory',
  defeat: 'The kingdom has fallen',
  timeout: '(time up)',
  edit: 'Edit the kingdoms',
  scrub: 'Position in the combat',
}

export const errors: typeof fr.errors = {
  notEnoughSeals: 'Not enough Seals.',
  soldOut: 'This wagon is empty.',
  outOfBounds: 'The building sticks out of the domain.',
  notOnPlot: 'You can only build on a plot.',
  overlap: 'A cell is already taken.',
  reserveFull: 'The Royal Reserve is full.',
  cannotMerge: 'Cannot merge: it takes the same building at the same level (3 at most).',
  unknown: 'Not possible.',
  plotNotEmpty: "An occupied plot can't be rotated or sold.",
  plotLocked: "The Village Square can't be sold.",
  wrongPhase: 'Not now.',
  notEnoughLives: 'Not with your last life: the run would end.',
  nothingToLose: 'No building to give up (starting buildings do not count).',
  cannotLevelUp: 'No building can level up.',
  renown: 'Not enough Renown.',
  fragments: 'Not enough fragments.',
  max: 'Already at the maximum.',
  badSave: 'Unreadable save file.',
}

export const preview: typeof fr.preview = {
  buyPrice: 'Price',
  sellPrice: 'Resale',
  effect: 'Effect',
  bonuses: 'Position bonuses',
  areas: {
    adjacent: 'Neighbouring cells',
    radius: 'Within a radius',
    row: 'Same row',
    column: 'Same column',
    above: 'Directly above',
    grid: 'Whole grid',
    edge: 'Edge of the domain',
    bottomRow: 'Bottom row',
  },
  damage: 'Damage',
  cooldown: 'Cooldown',
  accuracy: 'Accuracy',
  crit: 'Crit',
  percent: (n) => `${n}%`,
  card: (name) => `Card: ${name}`,
  produces: 'Produces',
  consumes: 'Consumes',
  perHit: 'per hit',
  heal: 'Heal',
  maxHp: 'Max HP',
  accuracyHint: (vigilance, smoke) =>
    `Chance to hit: +${vigilance} per Vigilance, −${smoke} per Smoke.`,
  critHint: (multiplier) => `Chance for a hit to deal ×${multiplier} damage.`,
  production: 'Production',
  consumption: 'Consumption',
  perSecond: 'per second',
  plot: 'Plot',
  cells: (n) => `${n} cell${n > 1 ? 's' : ''}`,
  plotNote: 'For now, a plot gives room to build; its effect is not yet applied in combat.',
}
