import type { CombatEvent, CombatResult, KingdomSnapshot, Resource, Side } from '@kingsplot/engine'

/** Événements d'un bâtiment qui le font clignoter pendant la lecture. */
export type BuildingFlash = 'trigger' | 'hit' | 'crit' | 'miss' | 'skipped'

/** Chiffre de dégâts affiché sur le royaume touché (pas de trait de tir, DESIGN.md §8). */
export interface Impact {
  key: string
  target: Side
  amount: number
  crit: boolean
  /** Ticks écoulés depuis l'impact, pour l'animation. */
  age: number
}

export interface PlaybackFrame {
  tick: number
  kingdoms: Record<Side, KingdomSnapshot>
  /** Dernier événement visible de chaque bâtiment (uid → type), sur la fenêtre de clignotement. */
  flashes: Map<string, BuildingFlash>
  /** Ressources manquantes des bâtiments qui viennent de sauter leur tour (uid → ressources). */
  shortages: Map<string, Resource[]>
  /** Événements notables récents, du plus récent au plus ancien. */
  log: CombatEvent[]
  impacts: Impact[]
  finished: boolean
}

/** Fenêtre de clignotement d'un bâtiment après son action, en ticks (0,3 s). */
const FLASH_TICKS = 3
const LOG_SIZE = 8
/** Durée d'affichage d'un chiffre de dégâts, en ticks (0,8 s). */
const IMPACT_TICKS = 8

const LOGGED: ReadonlySet<CombatEvent['type']> = new Set([
  'hit',
  'miss',
  'skipped',
  'heal',
  'armor',
  'status',
  'steal',
  'resource',
  'stun',
  'sacrifice',
  'combatEnd',
])

/**
 * Index d'un journal de combat pour la lecture : l'état des royaumes à n'importe quel tick.
 * Le combat doit être simulé avec `snapshotEveryTicks: 1` pour avoir un état par tick.
 */
export class Playback {
  readonly totalTicks: number
  private readonly snapshots: Record<Side, KingdomSnapshot>[] = []
  private readonly byTick: CombatEvent[][] = []

  constructor(readonly result: CombatResult) {
    this.totalTicks = result.ticks
    for (const event of result.events) {
      const events = this.byTick[event.tick] ?? []
      events.push(event)
      this.byTick[event.tick] = events
      if (event.type === 'combatStart' || event.type === 'snapshot' || event.type === 'combatEnd') {
        this.snapshots[event.tick] = event.kingdoms
      }
    }
  }

  /** État au tick donné (borné à [0, totalTicks]). */
  frame(tick: number): PlaybackFrame {
    const t = Math.max(0, Math.min(Math.floor(tick), this.totalTicks))
    let kingdoms: Record<Side, KingdomSnapshot> | undefined
    for (let i = t; i >= 0 && !kingdoms; i--) kingdoms = this.snapshots[i]
    if (!kingdoms) throw new Error('Journal sans état initial (combatStart)')

    const flashes = new Map<string, BuildingFlash>()
    const shortages = new Map<string, Resource[]>()
    for (let i = Math.max(0, t - FLASH_TICKS + 1); i <= t; i++) {
      for (const event of this.byTick[i] ?? []) {
        const flash = toFlash(event)
        if (flash && 'uid' in event && event.uid) flashes.set(event.uid, flash)
      }
    }
    // L'étiquette « Manque de … » reste une seconde, plus lisible qu'un clignotement
    for (let i = Math.max(0, t - 9); i <= t; i++) {
      for (const event of this.byTick[i] ?? []) {
        if (event.type === 'skipped') shortages.set(event.uid, event.missing)
        else if (event.type === 'trigger') shortages.delete(event.uid)
      }
    }

    const log: CombatEvent[] = []
    for (let i = t; i >= 0 && log.length < LOG_SIZE; i--) {
      const events = this.byTick[i] ?? []
      for (let j = events.length - 1; j >= 0 && log.length < LOG_SIZE; j--) {
        const event = events[j]
        if (event && LOGGED.has(event.type)) log.push(event)
      }
    }

    const impacts: Impact[] = []
    for (let i = Math.max(0, t - IMPACT_TICKS + 1); i <= t; i++) {
      ;(this.byTick[i] ?? []).forEach((event, j) => {
        if (event.type === 'hit' && event.hpDamage + event.absorbed > 0) {
          const target = event.side === 'A' ? 'B' : 'A'
          impacts.push({
            key: `${i}-${j}`,
            target,
            amount: event.hpDamage,
            crit: event.crit,
            age: t - i,
          })
        } else if (
          (event.type === 'burn' && event.damage > 0) ||
          (event.type === 'sacrifice' && event.amount > 0)
        ) {
          impacts.push({
            key: `${i}-${j}`,
            target: event.side,
            amount: event.type === 'burn' ? event.damage : event.amount,
            crit: false,
            age: t - i,
          })
        }
      })
    }

    return { tick: t, kingdoms, flashes, shortages, log, impacts, finished: t >= this.totalTicks }
  }
}

function toFlash(event: CombatEvent): BuildingFlash | undefined {
  switch (event.type) {
    case 'trigger':
      return 'trigger'
    case 'hit':
      return event.crit ? 'crit' : 'hit'
    case 'miss':
      return 'miss'
    case 'skipped':
      return 'skipped'
    default:
      return undefined
  }
}
