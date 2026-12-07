import type { GlobalEffect, Status } from '../effects/types.js'
import type { Rng } from '../rng/rng.js'
import type { Faction, Rarity, Resource } from '../types.js'
import type { RunRules } from './rules.js'

/**
 * Événements aléatoires entre deux combats (G-18, onglet Événements). Les effets arrivent déjà
 * lus par `@kingsplot/data` ; le moteur les tire au sort et les applique (`resolveEvent`).
 */

/** Effet sur le(s) prochain(s) combat(s). */
export type EventCombatEffect =
  | { kind: 'resource'; resource: Resource; amount: number }
  | { kind: 'status'; status: Status; amount: number }
  | { kind: 'maxHp'; amount: number }
  | { kind: 'drain'; resources: readonly Resource[] }

export type EventSimpleEffect =
  | { type: 'seals'; amount: number }
  | { type: 'lives'; amount: number }
  | { type: 'building'; rarity: Rarity }
  | { type: 'building'; buildingId: string }
  | { type: 'plot'; rarity: Rarity }
  | { type: 'relic' }
  | { type: 'levelUp'; mode: 'random' | 'choose' }
  | { type: 'modifier'; mode: 'random' }
  | { type: 'loseBuilding'; which: 'cheapest' }
  | { type: 'combat'; combats: number; effect: EventCombatEffect }
  | { type: 'reveal' }
  | { type: 'discount'; faction: Faction; amount: number }
  | { type: 'grove'; cells: number }
  | { type: 'freeRerolls'; count: number }
  | { type: 'elite' }

export type EventEffect =
  | EventSimpleEffect
  | {
      type: 'chance'
      p: number
      success: readonly EventSimpleEffect[]
      failure: readonly EventSimpleEffect[]
    }

export interface CatalogEventChoice {
  label: string
  effects: readonly EventEffect[]
}

export interface CatalogEvent {
  id: string
  name: string
  faction: Faction | 'any'
  minRound: number
  maxRound: number
  weight: number
  situation: string
  choices: readonly CatalogEventChoice[]
}

/** Bonus ou malus de combat gagné par un événement, pour `combats` combats encore. */
export interface CombatBuff {
  effect: EventCombatEffect
  combats: number
}

/**
 * Effets que le moteur ne sait pas encore jouer : les modificateurs (M01–M17) et la croissance
 * des Bosquets n'existent pas encore hors combat. Un événement qui en a un n'est pas tiré.
 */
const UNSUPPORTED = new Set<EventSimpleEffect['type']>(['modifier', 'grove'])

/** Tous les effets d'un choix, branches des tirages comprises. */
export function flatEffects(effects: readonly EventEffect[]): EventSimpleEffect[] {
  return effects.flatMap((e) => (e.type === 'chance' ? [...e.success, ...e.failure] : [e]))
}

export function eventSupported(event: CatalogEvent): boolean {
  return event.choices.every((c) => flatEffects(c.effects).every((e) => !UNSUPPORTED.has(e.type)))
}

export interface EventDrawInput {
  rules: RunRules
  events: readonly CatalogEvent[]
  faction: Exclude<Faction, 'neutral'>
  round: number
  elite: boolean
  /** Dernière manche qui a eu un événement (0 : aucune). */
  lastEventRound: number
  seen: readonly string[]
  rng: Rng
}

/**
 * Au début de la boutique d'une manche non élite, à partir de `eventFromRound` : `eventChance`
 * de chance, jamais deux manches de suite. Tirage pondéré (colonne Poids) parmi les événements
 * de la faction et de la fenêtre de manches, pas encore vus pendant la run.
 */
export function drawEvent(input: EventDrawInput): CatalogEvent | null {
  const { rules, round } = input
  if (input.elite || round < rules.eventFromRound) return null
  if (input.lastEventRound > 0 && round - input.lastEventRound <= 1) return null
  if (!input.rng.chance(rules.eventChance)) return null
  const pool = input.events.filter(
    (e) =>
      (e.faction === 'any' || e.faction === input.faction) &&
      e.minRound <= round &&
      round <= e.maxRound &&
      !input.seen.includes(e.id) &&
      eventSupported(e),
  )
  const total = pool.reduce((n, e) => n + e.weight, 0)
  if (total <= 0) return null
  let roll = input.rng.next() * total
  for (const e of pool) {
    roll -= e.weight
    if (roll < 0) return e
  }
  return pool[pool.length - 1] ?? null
}

/** Effets de combat (format des reliques) des bonus et malus d'événements en cours. */
export function buffEffects(buffs: readonly CombatBuff[]): GlobalEffect[] {
  const out: GlobalEffect[] = []
  for (const { effect } of buffs) {
    switch (effect.kind) {
      case 'resource':
        out.push({
          kind: 'combatStart',
          action: { type: 'gainResource', resource: effect.resource, amount: effect.amount },
        })
        break
      case 'status':
        out.push({
          kind: 'combatStart',
          action: {
            type: 'applyStatus',
            status: effect.status,
            amount: effect.amount,
            target: 'self',
          },
        })
        break
      case 'maxHp':
        out.push({ kind: 'maxHp', value: effect.amount })
        break
      case 'drain':
        // Le stock est borné à 0 : retirer plus que le stock maximal le vide.
        for (const resource of effect.resources) {
          out.push({
            kind: 'combatStart',
            action: { type: 'gainResource', resource, amount: -1000 },
          })
        }
        break
    }
  }
  return out
}
