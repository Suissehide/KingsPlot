import type { ui as fr } from '../fr/ui'

export const ui: typeof fr = {
  back: 'Back',
  renown: 'Renown',
  hitPoints: 'Hit points',
  combatClock: (seconds, end) => `Time: ${seconds} of ${end} seconds`,
  relicCategories: {
    combat: 'Combat',
    placement: 'Placement',
    economy: 'Economy',
    tags: 'Buildings',
    meta: 'Meta',
  },
  chosen: 'Chosen',
  relicSource: (source) => `From: ${source}`,
  locked: 'locked',
  level: (level) => `level ${level}`,
  kingdomLocked: 'Kingdom locked',
}
