import { factions, rarities, resources } from './enums.js'
import { type EventCombatEffect, type EventEffect, EventStatus } from './schemas.js'

/**
 * Lecture des codes d'effet des événements (onglet « Événements », vocabulaire de la Légende) :
 * `seals:-3; building:rare`, `next:status:plague:4`, `chance:0.5:relic|lives:-1`…
 * « — » ou une cellule vide : aucun effet (choix sûr).
 */

export type ParseResult = { ok: true; effects: EventEffect[] } | { ok: false; error: string }

const int = (s: string | undefined): number | null => {
  if (s === undefined || !/^[+-]?\d+$/.test(s.trim())) return null
  return Number(s.trim())
}

const isOneOf = <T extends string>(list: readonly T[], value: string | undefined): value is T =>
  value !== undefined && (list as readonly string[]).includes(value)

function parseCombat(parts: string[]): EventCombatEffect | string {
  const [head, ...rest] = parts
  if (head === 'status') {
    const status = EventStatus.safeParse(rest[0])
    const amount = int(rest[1])
    if (!status.success || amount === null || amount <= 0) return 'status:<statut>:N attendu'
    return { kind: 'status', status: status.data, amount }
  }
  if (head === 'maxHp') {
    const amount = int(rest[0])
    return amount === null ? 'maxHp:±N attendu' : { kind: 'maxHp', amount }
  }
  if (head === 'drain') {
    const list = (rest[0] ?? '').split(',').map((r) => r.trim())
    if (list.length === 0 || !list.every((r) => isOneOf(resources, r))) {
      return 'drain:<ressources> attendu'
    }
    return { kind: 'drain', resources: list as (typeof resources)[number][] }
  }
  if (isOneOf(resources, head)) {
    const amount = int(rest[0])
    return amount === null ? `${head}:±N attendu` : { kind: 'resource', resource: head, amount }
  }
  return `effet de combat inconnu « ${parts.join(':')} »`
}

function parseSimple(code: string): EventEffect | string {
  const parts = code.split(':').map((p) => p.trim())
  const [head, a, b] = parts
  switch (head) {
    case 'seals':
    case 'lives': {
      const amount = int(a)
      return amount === null ? `${head}:±N attendu` : { type: head, amount }
    }
    case 'building':
      if (isOneOf(rarities, a)) return { type: 'building', rarity: a }
      if (a !== undefined && /^B\d{2,3}$/.test(a)) return { type: 'building', buildingId: a }
      return 'building:<rareté ou ID> attendu'
    case 'plot':
      return isOneOf(rarities, a) ? { type: 'plot', rarity: a } : 'plot:<rareté> attendu'
    case 'relic':
      return { type: 'relic' }
    case 'levelUp':
      return a === 'random' || a === 'choose'
        ? { type: 'levelUp', mode: a }
        : 'levelUp:random|choose attendu'
    case 'modifier':
      return a === 'random' ? { type: 'modifier', mode: 'random' } : 'modifier:random attendu'
    case 'loseBuilding':
      return a === 'cheapest'
        ? { type: 'loseBuilding', which: 'cheapest' }
        : 'loseBuilding:cheapest attendu'
    case 'next':
    case 'combats3': {
      const effect = parseCombat(parts.slice(1))
      if (typeof effect === 'string') return effect
      return { type: 'combat', combats: head === 'next' ? 1 : 3, effect }
    }
    case 'reveal':
      return { type: 'reveal' }
    case 'elite':
      return { type: 'elite' }
    case 'discount': {
      const amount = int(b)
      if (!isOneOf(factions, a) || amount === null || amount <= 0) {
        return 'discount:<faction>:N attendu'
      }
      return { type: 'discount', faction: a, amount }
    }
    case 'grove': {
      const cells = int(a)
      return cells === null || cells <= 0 ? 'grove:+N attendu' : { type: 'grove', cells }
    }
    case 'rerolls': {
      const count = int(b)
      return a !== 'free' || count === null || count <= 0
        ? 'rerolls:free:N attendu'
        : { type: 'freeRerolls', count }
    }
    default:
      return `effet inconnu « ${code} »`
  }
}

/** Lit le code d'effet d'un choix. */
export function parseEventEffects(code: string | null): ParseResult {
  const trimmed = (code ?? '').trim()
  if (trimmed === '' || trimmed === '—' || trimmed === '-') return { ok: true, effects: [] }
  const effects: EventEffect[] = []
  for (const part of trimmed.split(';').map((p) => p.trim())) {
    if (part === '') continue
    if (part.startsWith('chance:')) {
      // chance:P:<effet>|<effet> — l'effet peut lui-même contenir des « : ».
      const match = /^chance:([0-9.]+):(.+)$/.exec(part)
      const p = match ? Number(match[1]) : Number.NaN
      const branches = match?.[2]?.split('|') ?? []
      if (!(p > 0 && p < 1) || branches.length !== 2) {
        return { ok: false, error: `« ${part} » : chance:P:<effet>|<effet> attendu` }
      }
      const [success, failure] = branches.map((x) => parseSimple(x))
      if (typeof success === 'string') return { ok: false, error: success }
      if (typeof failure === 'string') return { ok: false, error: failure }
      if (success === undefined || failure === undefined) continue
      if (success.type === 'chance' || failure.type === 'chance') {
        return { ok: false, error: 'chance imbriquée' }
      }
      effects.push({ type: 'chance', p, success: [success], failure: [failure] })
      continue
    }
    const effect = parseSimple(part)
    if (typeof effect === 'string') return { ok: false, error: effect }
    effects.push(effect)
  }
  return { ok: true, effects }
}
