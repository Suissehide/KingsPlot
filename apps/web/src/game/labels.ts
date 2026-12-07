import type { CombatEvent, Side } from '@kingsplot/engine'
import type { Messages } from '@/i18n/messages'

/** Couleur d'une ligne du journal : elle donne la teinte des chiffres. */
export type LogTone = 'damage' | 'heal' | 'armor' | 'status' | 'resource' | 'stun' | 'muted' | 'end'

/** Morceau de ligne : texte simple, nom de bâtiment ou de royaume, chiffre, statut, précision. */
export type LogPart =
  | { kind: 'text'; text: string }
  | { kind: 'side'; text: string; side: Side }
  | { kind: 'number'; text: string }
  | { kind: 'status'; text: string; status: string }
  | { kind: 'aside'; text: string }

export interface LogLine {
  tone: LogTone
  /** Royaume à l'origine de l'événement (bâtiment qui agit), s'il est connu. */
  actor?: Side
  /** Pour un statut : le statut posé (couleur). */
  status?: string
  text: string
  parts: LogPart[]
}

/**
 * Ligne du journal d'un événement, découpée pour la mise en forme (noms en gras à la couleur
 * de leur royaume, chiffres colorés, statuts en italique). Pas d'horodatage : le chrono suffit.
 * `nameOf` donne le nom d'un bâtiment posé, `ownerOf` le royaume qui le possède.
 */
export function describeEvent(
  event: CombatEvent,
  nameOf: (uid: string) => string,
  t: Messages,
  ownerOf: (uid: string) => Side | undefined = () => undefined,
): LogLine {
  const { labels } = t
  const log = labels.log
  const side = (s: Side) => labels.sides[s]
  const resource = (r: keyof typeof labels.resources) => labels.resources[r]
  const uid = 'uid' in event && event.uid ? event.uid : undefined
  const fallback = sideOf(event)
  const actor = uid ? (ownerOf(uid) ?? fallback) : fallback
  const who = uid ? nameOf(uid) : side(fallback)
  const tokens: { text: string; part: LogPart }[] = [
    { text: who, part: { kind: 'side', text: who, side: actor } },
  ]
  const sideToken = (s: Side) =>
    tokens.push({ text: side(s), part: { kind: 'side', text: side(s), side: s } })

  let tone: LogTone = 'muted'
  let status: string | undefined
  let text: string
  switch (event.type) {
    case 'hit':
      tone = 'damage'
      text = log.hit(who, event.hpDamage, event.crit, event.absorbed)
      break
    case 'miss':
      text = log.miss(who)
      break
    case 'skipped':
      text = log.skipped(who, event.missing.map(resource).join(labels.and))
      break
    case 'heal':
      tone = 'heal'
      text = log.heal(who, event.amount)
      break
    case 'armor':
      tone = 'armor'
      text = log.armor(who, event.amount)
      break
    case 'status': {
      tone = 'status'
      status = event.status
      const label = labels.statuses[event.status]
      const sign = event.delta > 0 ? '+' : ''
      tokens.push({ text: label, part: { kind: 'status', text: label, status: event.status } })
      sideToken(event.side)
      text = log.status(label, `${sign}${event.delta}`, side(event.side), event.total)
      break
    }
    case 'steal':
      tone = 'resource'
      text = log.steal(who, event.amount, resource(event.resource))
      break
    case 'resource':
      tone = 'resource'
      sideToken(event.side)
      text = log.resource(
        who,
        side(event.side),
        event.amount > 0,
        Math.abs(event.amount),
        resource(event.resource),
      )
      break
    case 'stun':
      tone = 'stun'
      sideToken(event.side)
      text = log.stun(who, side(event.side), event.ms / 1000)
      break
    case 'sacrifice':
      tone = 'damage'
      text = log.sacrifice(who, event.amount)
      break
    case 'burn':
      tone = 'damage'
      status = 'burn'
      sideToken(event.side)
      text = log.burn(event.damage, side(event.side))
      break
    case 'combatEnd':
      tone = 'end'
      text = log.combatEnd
      break
    default:
      text = event.type
  }
  return { tone, actor: uid ? actor : undefined, status, text, parts: split(text, tokens) }
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Découpe `text` en morceaux : noms connus, précisions entre parenthèses, chiffres. */
function split(text: string, tokens: { text: string; part: LogPart }[]): LogPart[] {
  const known = tokens.filter((tk) => tk.text).sort((a, b) => b.text.length - a.text.length)
  const names = known.map((tk) => escapeRegex(tk.text))
  const pattern = new RegExp(
    [
      ...(names.length ? [`(${names.join('|')})`] : []),
      '(\\([^)]*\\))',
      '([+−-]?\\d+(?:[.,]\\d+)?)',
    ].join('|'),
    'g',
  )
  const parts: LogPart[] = []
  let last = 0
  for (const m of text.matchAll(pattern)) {
    const index = m.index ?? 0
    if (index > last) parts.push({ kind: 'text', text: text.slice(last, index) })
    const value = m[0]
    const token = names.length ? known.find((tk) => tk.text === m[1]) : undefined
    if (token) parts.push(token.part)
    else if (value.startsWith('(')) parts.push({ kind: 'aside', text: value })
    else parts.push({ kind: 'number', text: value })
    last = index + value.length
  }
  if (last < text.length) parts.push({ kind: 'text', text: text.slice(last) })
  return parts
}

function sideOf(event: CombatEvent): Side {
  return 'side' in event ? event.side : 'A'
}
