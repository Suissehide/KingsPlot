import { EFFECTS } from '../effects/library.js'
import { type Action, type EffectLibrary, STATUSES, type Status } from '../effects/types.js'
import type { Placement } from '../grid/grid.js'
import { Rng } from '../rng/rng.js'
import { type CombatRules, DEFAULT_RULES } from '../rules.js'
import {
  type ActiveStats,
  computeKingdom,
  type DefLookup,
  type KingdomSetup,
} from '../stats/stats.js'
import { RESOURCES, type Resource } from '../types.js'
import type { CombatEvent, KingdomSnapshot, Side } from './events.js'

/** Les stocks sont tenus en millièmes d'unité pour rester en entiers (déterminisme, pas de dérive). */
const MILLI = 1000

export interface KingdomInput {
  placements: readonly Placement[]
}

export interface CombatInput {
  seed: number
  a: KingdomInput
  b: KingdomInput
  defs: DefLookup
  library?: EffectLibrary
  rules?: Partial<CombatRules>
}

export interface CombatResult {
  winner: Side | 'draw'
  reason: 'ko' | 'timeout'
  ticks: number
  events: CombatEvent[]
  final: Record<Side, KingdomSnapshot>
  setup: Record<Side, KingdomSetup>
}

interface BuildingState {
  stats: ActiveStats
  progressMs: number
}

interface KingdomState {
  side: Side
  hp: number
  maxHp: number
  armor: number
  /** Millièmes. */
  stock: Record<Resource, number>
  /** Millièmes. */
  maxStock: Record<Resource, number>
  /** Millièmes par tick (production + régénération de base). */
  income: Record<Resource, number>
  statuses: Record<Status, number>
  stunMs: number
  buildings: BuildingState[]
}

const other = (side: Side): Side => (side === 'A' ? 'B' : 'A')

/**
 * Simule un combat complet, instantanément. Même seed + mêmes entrées = même journal.
 * Ordre d'un tick (ARCHITECTURE.md) : production, statuts, cooldowns, résolution des
 * bâtiments prêts (A puis B, par position), fin du combat.
 */
export function simulateCombat(input: CombatInput): CombatResult {
  const rules: CombatRules = { ...DEFAULT_RULES, ...input.rules }
  const library = input.library ?? EFFECTS
  const rng = new Rng(input.seed)
  const events: CombatEvent[] = []

  const setup: Record<Side, KingdomSetup> = {
    A: computeKingdom(input.a.placements, input.defs, library, rules),
    B: computeKingdom(input.b.placements, input.defs, library, rules),
  }
  const k: Record<Side, KingdomState> = {
    A: initKingdom('A', setup.A, rules),
    B: initKingdom('B', setup.B, rules),
  }

  let tick = 0
  const snap = () => ({ A: snapshot(k.A), B: snapshot(k.B) })

  // Début de combat : les effets « Début de combat » (Passif déjà intégré aux stats).
  for (const side of ['A', 'B'] as const) {
    for (const { uid, action } of setup[side].combatStart) {
      applyAction(action, k[side], k[other(side)], uid, tick, rules, events)
    }
  }
  events.push({ type: 'combatStart', tick: 0, kingdoms: snap() })

  const maxTicks = Math.round((rules.maxDurationSeconds * 1000) / rules.tickMs)
  let winner: Side | 'draw' | null = null
  let reason: 'ko' | 'timeout' = 'ko'

  while (winner === null) {
    tick++
    const nowMs = tick * rules.tickMs

    // 1. Production.
    for (const s of [k.A, k.B]) {
      for (const r of RESOURCES) s.stock[r] = Math.min(s.maxStock[r], s.stock[r] + s.income[r])
    }

    // 2. Statuts.
    for (const s of [k.A, k.B]) tickStatuses(s, nowMs, tick, rules, events)

    // 3. Cooldowns (Siège de l'ennemi et Ferveur appliqués via les statuts du royaume).
    for (const s of [k.A, k.B]) {
      if (s.stunMs > 0) {
        s.stunMs = Math.max(0, s.stunMs - rules.tickMs)
        continue
      }
      const speed =
        (1 + rules.fervorSpeed * s.statuses.fervor) / (1 + rules.siegeCooldown * s.statuses.siege)
      for (const b of s.buildings) b.progressMs += rules.tickMs * speed
    }

    // 4. Bâtiments prêts, A puis B, dans l'ordre par position.
    for (const side of ['A', 'B'] as const) {
      const self = k[side]
      const enemy = k[other(side)]
      for (const b of self.buildings) {
        if (b.progressMs < b.stats.cooldownMs) continue
        b.progressMs -= b.stats.cooldownMs
        fire(b.stats, self, enemy, tick, rng, rules, events)
      }
    }

    if (rules.snapshotEveryTicks > 0 && tick % rules.snapshotEveryTicks === 0) {
      events.push({ type: 'snapshot', tick, kingdoms: snap() })
    }

    // 5. Fin du combat.
    const deadA = k.A.hp <= 0
    const deadB = k.B.hp <= 0
    if (deadA || deadB) {
      winner = deadA && deadB ? 'draw' : deadA ? 'B' : 'A'
    } else if (tick >= maxTicks) {
      // Mort subite provisoire (GDD §9) : le plus de PV restants gagne.
      reason = 'timeout'
      winner = k.A.hp === k.B.hp ? 'draw' : k.A.hp > k.B.hp ? 'A' : 'B'
    }
  }

  const final = snap()
  events.push({ type: 'combatEnd', tick, winner, reason, kingdoms: final })
  return { winner, reason, ticks: tick, events, final, setup }
}

function initKingdom(side: Side, setup: KingdomSetup, rules: CombatRules): KingdomState {
  const stock = {} as Record<Resource, number>
  const maxStock = {} as Record<Resource, number>
  const income = {} as Record<Resource, number>
  for (const r of RESOURCES) {
    maxStock[r] = rules.maxStock * MILLI
    stock[r] = Math.min(maxStock[r], Math.round(rules.startingStock[r] * MILLI))
    income[r] = Math.round(
      ((setup.production[r] + rules.baseRegen[r]) * MILLI * rules.tickMs) / 1000,
    )
  }
  const statuses = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>
  return {
    side,
    hp: setup.maxHp,
    maxHp: setup.maxHp,
    armor: 0,
    stock,
    maxStock,
    income,
    statuses,
    stunMs: 0,
    buildings: setup.actives.map((stats) => ({ stats, progressMs: 0 })),
  }
}

function snapshot(s: KingdomState): KingdomSnapshot {
  const resources = {} as Record<Resource, number>
  for (const r of RESOURCES) resources[r] = Math.round(s.stock[r] / 10) / 100
  return {
    hp: s.hp,
    maxHp: s.maxHp,
    armor: s.armor,
    resources,
    statuses: { ...s.statuses },
    stunMs: s.stunMs,
  }
}

function tickStatuses(
  s: KingdomState,
  nowMs: number,
  tick: number,
  rules: CombatRules,
  events: CombatEvent[],
): void {
  // Brûlure : dégâts chaque seconde (ignorent l'Armure, choix provisoire), puis décroissance.
  if (s.statuses.burn > 0 && nowMs % 1000 === 0) {
    const damage = s.statuses.burn * rules.burnDamagePerSecond
    s.hp = Math.max(0, s.hp - damage)
    events.push({ type: 'burn', tick, side: s.side, damage })
  }
  decay(s, 'burn', rules.burnDecaySeconds, nowMs, tick, events)
  decay(s, 'morale', rules.moraleDecaySeconds, nowMs, tick, events)
}

function decay(
  s: KingdomState,
  status: Status,
  everySeconds: number,
  nowMs: number,
  tick: number,
  events: CombatEvent[],
): void {
  if (s.statuses[status] <= 0 || nowMs % (everySeconds * 1000) !== 0) return
  s.statuses[status] -= 1
  events.push({ type: 'status', tick, side: s.side, status, delta: -1, total: s.statuses[status] })
}

/** Déclenchement d'un bâtiment Actif : paiement, actions, attaque. */
function fire(
  b: ActiveStats,
  self: KingdomState,
  enemy: KingdomState,
  tick: number,
  rng: Rng,
  rules: CombatRules,
  events: CombatEvent[],
): void {
  // 1. Paiement : toutes les ressources ou rien (G-07).
  const missing = b.costs.filter((c) => self.stock[c.resource] < c.amount * MILLI)
  if (missing.length > 0) {
    events.push({
      type: 'skipped',
      tick,
      side: self.side,
      uid: b.uid,
      missing: missing.map((c) => c.resource),
    })
    return
  }
  for (const c of b.costs) self.stock[c.resource] -= c.amount * MILLI
  events.push({ type: 'trigger', tick, side: self.side, uid: b.uid })

  for (const action of b.onTrigger) applyAction(action, self, enemy, b.uid, tick, rules, events)

  // 2. Attaque.
  const atk = b.attack
  if (atk === null) return
  const accuracy = atk.magic
    ? 1
    : clamp01(
        atk.accuracy +
          rules.vigilanceAccuracy * self.statuses.vigilance -
          rules.smokeAccuracy * self.statuses.smoke,
      )
  if (!rng.chance(accuracy)) {
    events.push({ type: 'miss', tick, side: self.side, uid: b.uid })
    return
  }
  const roll = rng.int(atk.damageMin, atk.damageMax)
  // Les dégâts magiques ne critiquent pas (Starlight Spire lèvera cette règle, M4).
  const crit = !atk.magic && rng.chance(clamp01(atk.critChance))
  const multiplier =
    (1 + atk.damagePct + rules.moraleDamage * self.statuses.morale) *
    (crit ? rules.critMultiplier : 1)
  const damage = Math.max(0, Math.round((roll + atk.damageFlat) * multiplier))
  const bypass = atk.magic || atk.ignoreArmor
  const absorbed = bypass ? 0 : Math.min(enemy.armor, damage)
  enemy.armor -= absorbed
  const hpDamage = Math.min(enemy.hp, damage - absorbed)
  enemy.hp -= hpDamage
  events.push({
    type: 'hit',
    tick,
    side: self.side,
    uid: b.uid,
    crit,
    magic: atk.magic,
    damage,
    absorbed,
    hpDamage,
  })

  // 3. Effets « à chaque frappe ».
  for (const action of b.onHit) applyAction(action, self, enemy, b.uid, tick, rules, events)
}

function applyAction(
  action: Action,
  self: KingdomState,
  enemy: KingdomState,
  uid: string,
  tick: number,
  rules: CombatRules,
  events: CombatEvent[],
): void {
  switch (action.type) {
    case 'applyStatus': {
      const target = action.target === 'self' ? self : enemy
      const cap = action.status === 'siege' ? rules.siegeMaxStacks : Number.POSITIVE_INFINITY
      const before = target.statuses[action.status]
      target.statuses[action.status] = Math.min(cap, before + action.amount)
      events.push({
        type: 'status',
        tick,
        side: target.side,
        uid,
        status: action.status,
        delta: target.statuses[action.status] - before,
        total: target.statuses[action.status],
      })
      return
    }
    case 'gainArmor': {
      const amount = Math.round(action.amount)
      self.armor += amount
      events.push({ type: 'armor', tick, side: self.side, uid, amount })
      return
    }
    case 'heal': {
      const factor = Math.max(0, 1 - rules.plagueHealing * self.statuses.plague)
      const amount = Math.min(self.maxHp - self.hp, Math.round(action.amount * factor))
      self.hp += amount
      events.push({ type: 'heal', tick, side: self.side, uid, amount })
      return
    }
    case 'stealResource': {
      const taken = Math.min(enemy.stock[action.resource], action.amount * MILLI)
      enemy.stock[action.resource] -= taken
      const r = action.resource
      self.stock[r] = Math.min(self.maxStock[r], self.stock[r] + taken)
      events.push({ type: 'steal', tick, side: self.side, uid, resource: r, amount: taken / MILLI })
      return
    }
  }
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x))
}
