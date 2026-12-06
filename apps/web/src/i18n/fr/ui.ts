/** Composants partagés (ui/). */
export const ui = {
  back: 'Retour',
  renown: 'Renommée',
  hitPoints: 'Points de vie',
  sunTimer: (seconds: number, suddenDeath: number) =>
    `Temps : ${seconds} secondes, mort subite à ${suddenDeath} secondes`,
  suddenDeath: 'Nuit : mort subite',
  relicCategories: {
    combat: 'Combat',
    placement: 'Placement',
    economy: 'Économie',
    tags: 'Bâtiments',
    meta: 'Méta',
  },
  chosen: 'Choisie',
  locked: 'verrouillé',
  level: (level: number) => `niveau ${level}`,
  kingdomLocked: 'Royaume verrouillé',
}
