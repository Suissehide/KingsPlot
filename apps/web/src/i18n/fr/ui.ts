/** Composants partagés (ui/). */
export const ui = {
  back: 'Retour',
  renown: 'Renommée',
  hitPoints: 'Points de vie',
  combatClock: (seconds: number, end: number) => `Temps : ${seconds} secondes sur ${end}`,
  relicCategories: {
    combat: 'Combat',
    placement: 'Placement',
    economy: 'Économie',
    tags: 'Bâtiments',
    meta: 'Méta',
  },
  chosen: 'Choisie',
  relicSource: (source: string) => `Provenance : ${source}`,
  locked: 'verrouillé',
  level: (level: number) => `niveau ${level}`,
  kingdomLocked: 'Royaume verrouillé',
}
