import {
  type CombatEvent,
  type CombatResult,
  DEFAULT_RULES,
  type KingdomSnapshot,
  type Resource,
  type Side,
} from '@kingsplot/engine'

/** Événements d'un bâtiment qui le font clignoter pendant la lecture. */
export type BuildingFlash = 'trigger' | 'hit' | 'crit' | 'miss' | 'skipped'

/**
 * Chiffre flottant au-dessus d'un bâtiment. Dégâts : sur le domaine touché, posé sur un de ses
 * bâtiments, avec un nuage d'impact (pas de trait de tir, DESIGN.md §8). Soin, Armure et raté :
 * au-dessus du bâtiment qui agit.
 */
export interface Impact {
  key: string
  /** Domaine où le chiffre s'affiche. */
  target: Side
  kind: 'damage' | 'heal' | 'armor' | 'miss' | 'burn'
  amount: number
  crit: boolean
  /** Coup magique (étincelles bleues). */
  magic?: boolean
  /** Bâtiment au-dessus duquel s'affiche le chiffre ; absent = un bâtiment du domaine touché. */
  uid?: string
  /** Ticks écoulés depuis l'événement (avec la fraction de tick), pour l'animation. */
  age: number
}

/** Recharge d'un bâtiment Actif : anneau de cooldown au-dessus de lui. */
export interface Cooldown {
  /** Remplissage de 0 à 1 jusqu'à la prochaine action. */
  progress: number
  /** Ticks écoulés depuis la dernière action (déclenchement ou tour sauté), s'il y en a eu. */
  firedAge?: number
}

/** Coups reçus par un royaume, pour secouer son étendard et laisser une traînée sur ses PV. */
export interface HitState {
  /** Ticks depuis le dernier coup reçu (PV ou Armure). */
  age?: number
  crit: boolean
  /** L'Armure a encaissé une partie du dernier coup. */
  absorbed: boolean
  /** PV un peu avant, pour la traînée qui suit la barre de vie. */
  trailHp: number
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
  hits: Record<Side, HitState>
  finished: boolean
}

/** Fenêtre de clignotement d'un bâtiment après son action, en ticks (0,3 s). */
const FLASH_TICKS = 3
const LOG_SIZE = 8
/** Durée d'affichage d'un chiffre flottant, en ticks (1 s). */
export const IMPACT_TICKS = 10
/** Retard de la traînée de la barre de vie, en ticks (0,6 s). */
const TRAIL_TICKS = 6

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
  /** Ticks où chaque bâtiment Actif a agi (déclenchement ou tour sauté), dans l'ordre. */
  private readonly fires = new Map<string, number[]>()
  /** Ticks où chaque royaume a reçu un coup, et s'il s'agissait d'un critique. */
  private readonly hitTicks: Record<Side, { tick: number; crit: boolean; absorbed: boolean }[]> = {
    A: [],
    B: [],
  }

  /** Ticks des coups critiques, pour le temps d'arrêt à l'impact. */
  readonly critTicks: number[] = []

  constructor(readonly result: CombatResult) {
    this.totalTicks = result.ticks
    for (const side of ['A', 'B'] as const) {
      for (const active of result.setup[side].actives) this.fires.set(active.uid, [])
    }
    for (const event of result.events) {
      const events = this.byTick[event.tick] ?? []
      events.push(event)
      this.byTick[event.tick] = events
      if (event.type === 'combatStart' || event.type === 'snapshot' || event.type === 'combatEnd') {
        this.snapshots[event.tick] = event.kingdoms
      } else if (event.type === 'trigger' || event.type === 'skipped') {
        const list = this.fires.get(event.uid)
        if (list && list[list.length - 1] !== event.tick) list.push(event.tick)
      } else if (event.type === 'hit' && event.hpDamage + event.absorbed > 0) {
        if (event.crit && this.critTicks[this.critTicks.length - 1] !== event.tick) {
          this.critTicks.push(event.tick)
        }
        this.hitTicks[event.side === 'A' ? 'B' : 'A'].push({
          tick: event.tick,
          crit: event.crit,
          absorbed: event.absorbed > 0,
        })
      } else if (event.type === 'burn' && event.damage > 0) {
        this.hitTicks[event.side].push({ tick: event.tick, crit: false, absorbed: false })
      }
    }
  }

  /** Événements des ticks ]from, to], dans l'ordre du journal. */
  eventsBetween(from: number, to: number): CombatEvent[] {
    const out: CombatEvent[] = []
    const start = Math.max(0, Math.floor(from) + 1)
    const end = Math.min(Math.floor(to), this.totalTicks)
    for (let i = start; i <= end; i++) out.push(...(this.byTick[i] ?? []))
    return out
  }

  private kingdomsAt(t: number): Record<Side, KingdomSnapshot> {
    let kingdoms: Record<Side, KingdomSnapshot> | undefined
    for (let i = t; i >= 0 && !kingdoms; i--) kingdoms = this.snapshots[i]
    if (!kingdoms) throw new Error('Journal sans état initial (combatStart)')
    return kingdoms
  }

  /**
   * Recharge de chaque bâtiment Actif au tick donné (fraction comprise). Le moteur ne publie pas
   * la recharge : on interpole entre deux actions réelles, ce qui suit aussi les étourdissements
   * et les accélérations. Avant la première action, on part de la charge de départ.
   */
  cooldowns(tick: number): Map<string, Cooldown> {
    const now = Math.max(0, Math.min(tick, this.totalTicks))
    const out = new Map<string, Cooldown>()
    for (const side of ['A', 'B'] as const) {
      const setup = this.result.setup[side]
      for (const active of setup.actives) {
        const fires = this.fires.get(active.uid) ?? []
        let last: number | undefined
        let next: number | undefined
        for (const f of fires) {
          if (f <= now) last = f
          else {
            next = f
            break
          }
        }
        const from = last ?? 0
        const base = last === undefined ? setup.defense.startCharge : 0
        const span = next !== undefined ? next - from : active.cooldownMs / DEFAULT_RULES.tickMs
        const progress =
          next !== undefined
            ? base + ((1 - base) * (now - from)) / Math.max(1, span)
            : Math.min(0.97, base + (now - from) / Math.max(1, span))
        out.set(active.uid, {
          progress: Math.max(0, Math.min(1, progress)),
          firedAge: last === undefined ? undefined : now - last,
        })
      }
    }
    return out
  }

  /** État au tick donné (borné à [0, totalTicks]) ; la fraction de tick sert aux animations. */
  frame(tick: number): PlaybackFrame {
    const exact = Math.max(0, Math.min(tick, this.totalTicks))
    const t = Math.floor(exact)
    const kingdoms = this.kingdomsAt(t)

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
            kind: 'damage',
            amount: event.hpDamage,
            crit: event.crit,
            magic: event.magic,
            age: exact - i,
          })
        } else if (event.type === 'burn' && event.damage > 0) {
          impacts.push({
            key: `${i}-${j}`,
            target: event.side,
            kind: 'burn',
            amount: event.damage,
            crit: false,
            age: exact - i,
          })
        } else if (event.type === 'sacrifice' && event.amount > 0) {
          impacts.push({
            key: `${i}-${j}`,
            target: event.side,
            kind: 'damage',
            amount: event.amount,
            crit: false,
            uid: event.uid,
            age: exact - i,
          })
        } else if (
          (event.type === 'heal' || event.type === 'armor') &&
          event.amount > 0 &&
          this.fires.has(event.uid)
        ) {
          impacts.push({
            key: `${i}-${j}`,
            target: event.side,
            kind: event.type,
            amount: event.amount,
            crit: false,
            uid: event.uid,
            age: exact - i,
          })
        } else if (event.type === 'miss') {
          impacts.push({
            key: `${i}-${j}`,
            target: event.side,
            kind: 'miss',
            amount: 0,
            crit: false,
            uid: event.uid,
            age: exact - i,
          })
        }
      })
    }

    const trail = this.kingdomsAt(Math.max(0, t - TRAIL_TICKS))
    const hits = {} as Record<Side, HitState>
    for (const side of ['A', 'B'] as const) {
      let last: { tick: number; crit: boolean; absorbed: boolean } | undefined
      for (const h of this.hitTicks[side]) {
        if (h.tick > t) break
        last = h
      }
      hits[side] = {
        age: last ? exact - last.tick : undefined,
        crit: last?.crit ?? false,
        absorbed: last?.absorbed ?? false,
        trailHp: Math.max(kingdoms[side].hp, trail[side].hp),
      }
    }

    return {
      tick: t,
      kingdoms,
      flashes,
      shortages,
      log,
      impacts,
      hits,
      finished: t >= this.totalTicks,
    }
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
