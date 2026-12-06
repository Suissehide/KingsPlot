import type { ui as fr } from '../fr/ui'

export const ui: typeof fr = {
  back: 'Back',
  renown: 'Renown',
  hitPoints: 'Hit points',
  sunTimer: (seconds, suddenDeath) =>
    `Time: ${seconds} seconds, sudden death at ${suddenDeath} seconds`,
  suddenDeath: 'Night: sudden death',
  relicCategories: {
    combat: 'Combat',
    placement: 'Placement',
    economy: 'Economy',
    tags: 'Buildings',
    meta: 'Meta',
  },
  chosen: 'Chosen',
  locked: 'locked',
  level: (level) => `level ${level}`,
  kingdomLocked: 'Kingdom locked',
}
