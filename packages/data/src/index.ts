import buildingsJson from './generated/buildings.json' with { type: 'json' }
import decorJson from './generated/decor.json' with { type: 'json' }
import eventsJson from './generated/events.json' with { type: 'json' }
import evolutionsJson from './generated/evolutions.json' with { type: 'json' }
import modifiersJson from './generated/modifiers.json' with { type: 'json' }
import opponentsJson from './generated/opponents.json' with { type: 'json' }
import plotsJson from './generated/plots.json' with { type: 'json' }
import relicsJson from './generated/relics.json' with { type: 'json' }
import textsJson from './generated/texts.json' with { type: 'json' }
import type {
  Building,
  ContentText,
  Decor,
  Evolution,
  GameEvent,
  Locale,
  Modifier,
  Plot,
  Relic,
} from './schemas.js'

export * from './enums.js'
export { parseEventEffects } from './event-effects.js'
export * from './schemas.js'

// Les JSON sont validés par zod à la génération (`pnpm data:build`) et à nouveau
// dans les tests ; on les expose ici avec leurs types précis.
const typed = <T>(json: unknown) => json as readonly T[]

export const buildings = typed<Building>(buildingsJson)
export const decor = typed<Decor>(decorJson)
export const plots = typed<Plot>(plotsJson)
export const relics = typed<Relic>(relicsJson)
export const modifiers = typed<Modifier>(modifiersJson)
export const evolutions = typed<Evolution>(evolutionsJson)
/** Événements aléatoires entre deux combats (onglet Événements, G-18). */
export const events = typed<GameEvent>(eventsJson)

/**
 * Royaume adverse prêt (G-17), enregistré dans une run du simulateur jouée avec les règles du
 * jeu. Généré par `pnpm --filter @kingsplot/balance opponents`, pas par `pnpm data:build`.
 */
export interface ReadyOpponent {
  round: number
  faction: 'crown' | 'dwarves' | 'elves' | 'necropolis'
  /** Au-dessus de la moyenne de sa manche, sans les tout meilleurs (réserve des élites). */
  strong: boolean
  /** [ID du bâtiment, x, y, rotation, niveau, taille (Bosquets)] */
  placements: readonly (readonly [string, number, number, number, number, number?])[]
  /** [ID de la parcelle, x, y, rotation], sans la Village Square (aucun bonus). */
  plots?: readonly (readonly [string, number, number, number])[]
}

/** Réserve d'adversaires prêts, par manche et par faction. */
export const opponents = opponentsJson as unknown as readonly ReadyOpponent[]

/** Textes de chaque contenu en français et en anglais, indexés par ID (onglet Traductions). */
export const texts = textsJson as Readonly<Record<string, ContentText>>

/** Nom d'un contenu (bâtiment, parcelle, relique…) dans la langue demandée. */
export function contentName(id: string, locale: Locale): string {
  return texts[id]?.name[locale] ?? id
}

/** Texte d'effet d'un contenu dans la langue demandée. */
export function contentEffect(id: string, locale: Locale): string {
  return texts[id]?.effect[locale] ?? ''
}

/** Texte de production d'un bâtiment dans la langue demandée, `null` s'il n'en a pas. */
export function contentProduction(id: string, locale: Locale): string | null {
  return texts[id]?.production?.[locale] ?? null
}
