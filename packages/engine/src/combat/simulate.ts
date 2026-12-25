import { EFFECTS } from '../effects/library.js'
import {
  type EffectLibrary,
  type GlobalEffect,
  NEGATIVE_STATUSES,
  STATUSES,
  type Status,
} from '../effects/types.js'
import type { Placement } from '../grid/grid.js'
import { Rng } from '../rng/rng.js'
import { type CombatRules, DEFAULT_RULES } from '../rules.js'
import {
  type ActiveStats,
  computeKingdom,
  type DefLookup,
  type KingdomDefense,
  type KingdomPlot,
  type KingdomSetup,
  type RuntimeAction,
} from '../stats/stats.js'
import { RESOURCES, type Resource } from '../types.js'
import type { CombatEvent, KingdomSnapshot, Side } from './events.js'

/** Les stocks sont tenus en millièmes d'unité pour rester en entiers (déterminisme, pas de dérive). */
const MILLI = 1000

export interface KingdomInput {
  placements: readonly Placement[]
  /** Effets du royaume entier (reliques). */
  effects?: readonly GlobalEffect[]
  /** Part des PV au début du combat (1 par défaut) : royaume déjà blessé. */
  hpRatio?: number
  /** Parcelles posées : leurs effets visent les bâtiments entièrement posés dessus. */
  plots?: readonly KingdomPlot[]
}

/** Ordre donné par un joueur pendant le combat, appliqué au début du tick `tick`. */
export interface CombatOrder {
  tick: number
  side: Side
  id: string
  actions: readonly RuntimeAction[]
}

export interface CombatInput {
  seed: number
  a: KingdomInput
  b: KingdomInput
  defs: DefLookup
  library?: EffectLibrary
  rules?: Partial<CombatRules>
  /** Un ordre ne change rien aux ticks d'avant : on peut rejouer le combat avec un ordre de plus. */
  orders?: readonly CombatOrder[]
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
  /** L'attaque précédente a raté (bonus de précision `missAccuracy`). */
  missed: boolean
  /** A déjà touché pendant ce combat (`firstHitCrits`). */
  hasHit: boolean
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
  byUid: Map<string, BuildingState>
  defense: KingdomDefense
  /** Reste fractionnaire des charges résistées, par statut (déterminisme sans arrondi). */
  resistCarry: Record<Status, number>
  /** Renforts en attente (Blood Altar) : le premier bâtiment visé qui touche les consomme. */
  empowers: { uids: ReadonlySet<string>; amount: number }[]
  onEnemyCrit: { uid: string; action: RuntimeAction }[]
}

interface Ctx {
  self: KingdomState
  enemy: KingdomState
  uid: string
  tick: number
  rng: Rng
  rules: CombatRules
  events: CombatEvent[]
  /** Bâtiment Actif source, absent pour une action de début de combat ou une réaction. */
  building?: BuildingState
  /** Dégâts infligés aux PV par la frappe en cours (vol de vie). */
  hpDamage?: number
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
    A: computeKingdom(
      input.a.placements,
      input.defs,
      library,
      rules,
      input.a.effects,
      input.a.plots,
    ),
    B: computeKingdom(
      input.b.placements,
      input.defs,
      library,
      rules,
      input.b.effects,
      input.b.plots,
    ),
  }
  const k: Record<Side, KingdomState> = {
    A: initKingdom('A', setup.A, rules),
    B: initKingdom('B', setup.B, rules),
  }

  for (const [side, from] of [
    ['A', input.a],
    ['B', input.b],
  ] as const) {
    if (from.hpRatio !== undefined) {
      k[side].hp = Math.max(1, Math.round(k[side].maxHp * from.hpRatio))
    }
  }

  let tick = 0
  const snap = () => ({ A: snapshot(k.A), B: snapshot(k.B) })

  // Début de combat : les effets « Début de combat » (Passif déjà intégré aux stats).
  for (const side of ['A', 'B'] as const) {
    for (const { uid, action } of setup[side].combatStart) {
      applyAction(action, { self: k[side], enemy: k[other(side)], uid, tick, rng, rules, events })
    }
  }
  events.push({ type: 'combatStart', tick: 0, kingdoms: snap() })

  const maxTicks = Math.round((rules.maxDurationSeconds * 1000) / rules.tickMs)
  let winner: Side | 'draw' | null = null
  let reason: 'ko' | 'timeout' = 'ko'

  while (winner === null) {
    tick++
    const nowMs = tick * rules.tickMs
    const before = { A: k.A.hp, B: k.B.hp }

    // 0. Ordres du joueur.
    for (const o of input.orders ?? []) {
      if (o.tick !== tick) continue
      const ctx = { self: k[o.side], enemy: k[other(o.side)], uid: o.id, tick, rng, rules, events }
      for (const action of o.actions) applyAction(action, ctx)
    }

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
        fire(b, { self, enemy, uid: b.stats.uid, tick, rng, rules, events, building: b })
      }
    }

    if (rules.snapshotEveryTicks > 0 && tick % rules.snapshotEveryTicks === 0) {
      events.push({ type: 'snapshot', tick, kingdoms: snap() })
    }

    // 5. Fin du combat.
    const deadA = k.A.hp <= 0
    const deadB = k.B.hp <= 0
    if (deadA || deadB) {
      // Tombés ensemble (embrasement) : celui qui avait le plus de PV juste avant gagne.
      const lead = before.A - before.B
      if (deadA && deadB) winner = lead === 0 ? 'draw' : lead > 0 ? 'A' : 'B'
      else winner = deadA ? 'B' : 'A'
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
    maxStock[r] = Math.round((rules.maxStock + setup.maxStockBonus[r]) * MILLI)
    stock[r] = Math.min(maxStock[r], Math.round(rules.startingStock[r] * MILLI))
    income[r] = Math.round(
      ((setup.production[r] + rules.baseRegen[r]) * MILLI * rules.tickMs) / 1000,
    )
  }
  const statuses = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>
  const buildings: BuildingState[] = setup.actives.map((stats) => ({
    stats,
    progressMs: Math.round(stats.cooldownMs * setup.defense.startCharge),
    missed: false,
    hasHit: false,
  }))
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
    buildings,
    byUid: new Map(buildings.map((b) => [b.stats.uid, b])),
    defense: setup.defense,
    resistCarry: Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>,
    empowers: [],
    onEnemyCrit: setup.onEnemyCrit,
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
  // Embrasement : Brûlure croissante sur les deux royaumes, sans résistance possible.
  if (nowMs >= rules.blazeFromSeconds * 1000 && nowMs % 1000 === 0 && rules.blazePerSecond > 0) {
    s.statuses.burn += rules.blazePerSecond
    events.push({
      type: 'status',
      tick,
      side: s.side,
      status: 'burn',
      delta: rules.blazePerSecond,
      total: s.statuses.burn,
    })
  }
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
function fire(b: BuildingState, ctx: Ctx): void {
  const { self, tick, events } = ctx
  const stats = b.stats
  // 1. Paiement : toutes les ressources ou rien (G-07).
  const missing = stats.costs.filter((c) => self.stock[c.resource] < c.amount * MILLI)
  if (missing.length > 0) {
    events.push({
      type: 'skipped',
      tick,
      side: self.side,
      uid: stats.uid,
      missing: missing.map((c) => c.resource),
    })
    return
  }
  for (const c of stats.costs) self.stock[c.resource] -= c.amount * MILLI
  events.push({ type: 'trigger', tick, side: self.side, uid: stats.uid })

  for (const action of stats.onTrigger) applyAction(action, ctx)

  // 2. Attaque.
  if (stats.attack !== null) attack(b, ctx, true)
}

function attack(b: BuildingState, ctx: Ctx, primary: boolean): void {
  const { self, enemy, tick, rng, rules, events } = ctx
  const stats = b.stats
  const atk = stats.attack
  if (atk === null) return

  const smoke = atk.ignoreSmoke ? 0 : rules.smokeAccuracy * self.statuses.smoke
  const missBonus = b.missed ? atk.missAccuracy : 0
  const accuracy = atk.magic
    ? 1
    : clamp01(atk.accuracy + missBonus + rules.vigilanceAccuracy * self.statuses.vigilance - smoke)
  if (!rng.chance(accuracy)) {
    b.missed = true
    events.push({ type: 'miss', tick, side: self.side, uid: stats.uid })
    if (primary) for (const action of stats.onMiss) applyAction(action, ctx)
    return
  }
  b.missed = false

  const roll = rng.int(atk.damageMin, atk.damageMax)
  let critChance = atk.critChance
  for (const c of atk.critVsStatus) if (enemy.statuses[c.status] > 0) critChance += c.value
  // Les dégâts magiques ne critiquent pas, sauf sous Starlight Spire (`magicCanCrit`).
  const canCrit = !atk.magic || atk.magicCanCrit
  const crit = canCrit && ((atk.firstHitCrits && !b.hasHit) || rng.chance(clamp01(critChance)))
  b.hasHit = true

  let flat = atk.damageFlat
  for (const d of atk.damagePerEnemyStatus) flat += d.value * enemy.statuses[d.status]
  const empower = self.empowers.findIndex((e) => e.uids.has(stats.uid))
  if (empower >= 0) {
    flat += self.empowers[empower]?.amount ?? 0
    self.empowers.splice(empower, 1)
  }

  const multiplier =
    (1 +
      atk.damagePct +
      (atk.magic ? atk.magicDamagePct : 0) +
      rules.moraleDamage * self.statuses.morale) *
    (crit ? rules.critMultiplier + atk.critMultiplierBonus : 1)
  const raw = Math.max(0, Math.round((roll + flat) * multiplier))
  const damage = Math.max(0, raw - enemy.defense.incomingDamageFlat)
  const bypass = atk.ignoreArmor || (atk.magic && !enemy.defense.armorBlocksMagic)
  const usableArmor = bypass ? 0 : Math.floor(enemy.armor * (1 - atk.armorPierce))
  const absorbed = Math.min(usableArmor, damage)
  enemy.armor -= absorbed
  const hpDamage = Math.min(enemy.hp, damage - absorbed)
  enemy.hp -= hpDamage
  events.push({
    type: 'hit',
    tick,
    side: self.side,
    uid: stats.uid,
    crit,
    magic: atk.magic,
    damage,
    absorbed,
    hpDamage,
  })

  // 3. Effets « à chaque frappe », puis sur critique.
  const hitCtx = { ...ctx, hpDamage }
  for (const action of stats.onHit) applyAction(action, hitCtx)
  if (crit) {
    if (primary) for (const action of stats.onCrit) applyAction(action, hitCtx)
    for (const r of enemy.onEnemyCrit) {
      applyAction(r.action, { ...ctx, self: enemy, enemy: self, uid: r.uid, building: undefined })
    }
  }
}

function addStatus(
  target: KingdomState,
  status: Status,
  amount: number,
  fromEnemy: boolean,
  ctx: Ctx,
): void {
  const { rules, events, tick, uid } = ctx
  let applied = amount
  const resist = fromEnemy ? target.defense.statusResist[status] : 0
  if (resist > 0) {
    target.resistCarry[status] += amount * (1 - resist)
    applied = Math.floor(target.resistCarry[status] + 1e-9)
    target.resistCarry[status] -= applied
  }
  const cap = status === 'siege' ? rules.siegeMaxStacks : Number.POSITIVE_INFINITY
  const before = target.statuses[status]
  target.statuses[status] = Math.min(cap, before + applied)
  events.push({
    type: 'status',
    tick,
    side: target.side,
    uid,
    status,
    delta: target.statuses[status] - before,
    total: target.statuses[status],
  })
}

function gain(s: KingdomState, r: Resource, milli: number, ctx: Ctx): void {
  const before = s.stock[r]
  s.stock[r] = Math.max(0, Math.min(s.maxStock[r], before + milli))
  const delta = s.stock[r] - before
  if (delta !== 0) {
    ctx.events.push({
      type: 'resource',
      tick: ctx.tick,
      side: s.side,
      uid: ctx.uid,
      resource: r,
      amount: delta / MILLI,
    })
  }
}

function heal(s: KingdomState, amount: number, ctx: Ctx): void {
  const factor =
    Math.max(0, 1 - ctx.rules.plagueHealing * s.statuses.plague) * (1 + s.defense.healingPct)
  const healed = Math.min(s.maxHp - s.hp, Math.round(amount * factor))
  s.hp += healed
  ctx.events.push({ type: 'heal', tick: ctx.tick, side: s.side, uid: ctx.uid, amount: healed })
}

function applyAction(action: RuntimeAction, ctx: Ctx): void {
  const { self, enemy, uid, tick, events } = ctx
  switch (action.type) {
    case 'applyStatus': {
      const target = action.target === 'self' ? self : enemy
      addStatus(target, action.status, action.amount, action.target === 'enemy', ctx)
      return
    }
    case 'gainArmor': {
      const amount = Math.round(action.amount)
      self.armor += amount
      events.push({ type: 'armor', tick, side: self.side, uid, amount })
      return
    }
    case 'heal':
      heal(self, action.amount, ctx)
      return
    case 'lifesteal':
      heal(self, (ctx.hpDamage ?? 0) * action.pct, ctx)
      return
    case 'stealResource': {
      const taken = Math.min(enemy.stock[action.resource], action.amount * MILLI)
      enemy.stock[action.resource] -= taken
      const r = action.resource
      self.stock[r] = Math.min(self.maxStock[r], self.stock[r] + taken)
      events.push({ type: 'steal', tick, side: self.side, uid, resource: r, amount: taken / MILLI })
      return
    }
    case 'gainResource':
      gain(self, action.resource, Math.round(action.amount * MILLI), ctx)
      return
    case 'drainResource':
      gain(enemy, action.resource, -Math.round(action.amount * MILLI), ctx)
      return
    case 'gainResourcePct':
      gain(self, action.resource, Math.floor(self.stock[action.resource] * action.pct), ctx)
      return
    case 'exchange': {
      // Plus abondante et plus rare, départagées par l'ordre des ressources.
      let most: Resource = RESOURCES[0]
      let least: Resource = RESOURCES[0]
      for (const r of RESOURCES) {
        if (self.stock[r] > self.stock[most]) most = r
        if (self.stock[r] < self.stock[least]) least = r
      }
      if (most === least) return
      const room = self.maxStock[least] - self.stock[least]
      const moved = Math.min(self.stock[most], action.amount * MILLI, room)
      if (moved <= 0) return
      gain(self, most, -moved, ctx)
      gain(self, least, moved, ctx)
      return
    }
    case 'cleanse': {
      let status: Status | undefined
      if (action.status === 'negative') {
        for (const s of NEGATIVE_STATUSES) {
          if (
            self.statuses[s] > 0 &&
            (status === undefined || self.statuses[s] > self.statuses[status])
          )
            status = s
        }
      } else status = action.status
      if (status === undefined || self.statuses[status] <= 0) return
      const removed =
        action.charges === 'all'
          ? self.statuses[status]
          : Math.min(self.statuses[status], action.charges)
      self.statuses[status] -= removed
      events.push({
        type: 'status',
        tick,
        side: self.side,
        uid,
        status,
        delta: -removed,
        total: self.statuses[status],
      })
      return
    }
    case 'chance': {
      const branch = ctx.rng.chance(action.p) ? action.success : action.failure
      for (const a of branch) applyAction(a, ctx)
      return
    }
    case 'stun':
      enemy.stunMs = Math.max(enemy.stunMs, action.ms)
      events.push({ type: 'stun', tick, side: enemy.side, uid, ms: action.ms })
      return
    case 'sacrifice': {
      const amount = Math.min(self.hp, action.amount)
      self.hp -= amount
      events.push({ type: 'sacrifice', tick, side: self.side, uid, amount })
      return
    }
    case 'empower':
      if (action.uids.length > 0)
        self.empowers.push({ uids: new Set(action.uids), amount: action.amount })
      return
    case 'triggerBuildings':
      for (const target of action.uids) {
        const b = self.byUid.get(target)
        if (b) b.progressMs = Math.max(b.progressMs, b.stats.cooldownMs)
      }
      return
    case 'refundCooldown':
      if (ctx.building) {
        ctx.building.progressMs += Math.round(ctx.building.stats.cooldownMs * action.fraction)
      }
      return
    case 'extraAttack':
      if (ctx.building) attack(ctx.building, ctx, false)
      return
  }
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x))
}
