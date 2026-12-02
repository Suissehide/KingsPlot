import type { CombatEvent, Status } from '@kingsplot/engine'
import { buildingById, RESOURCE_LABELS } from './catalog'

export const STATUS_LABELS: Record<Status, string> = {
  burn: 'Brûlure',
  plague: 'Peste',
  siege: 'Siège',
  morale: 'Moral',
  vigilance: 'Vigilance',
  smoke: 'Fumée',
  fervor: 'Ferveur',
}

export const SIDE_LABELS = { A: 'Ton royaume', B: 'Adversaire' } as const

/** Texte d'un événement du journal ; `nameOf` donne le nom d'un bâtiment posé d'après son uid. */
export function describeEvent(event: CombatEvent, nameOf: (uid: string) => string): string {
  const seconds = `${(event.tick / 10).toFixed(1)} s`
  const who = 'uid' in event && event.uid ? nameOf(event.uid) : SIDE_LABELS[sideOf(event)]
  switch (event.type) {
    case 'hit': {
      const crit = event.crit ? ' (critique)' : ''
      const armor = event.absorbed > 0 ? `, ${event.absorbed} absorbés par l'Armure` : ''
      return `${seconds} · ${who} touche : ${event.hpDamage} PV${crit}${armor}`
    }
    case 'miss':
      return `${seconds} · ${who} rate sa cible`
    case 'skipped':
      return `${seconds} · ${who} manque de ${event.missing.map((r) => RESOURCE_LABELS[r]).join(' et ')}`
    case 'heal':
      return `${seconds} · ${who} soigne ${event.amount} PV`
    case 'armor':
      return `${seconds} · ${who} donne ${event.amount} d'Armure`
    case 'status': {
      const sign = event.delta > 0 ? '+' : ''
      return `${seconds} · ${STATUS_LABELS[event.status]} ${sign}${event.delta} sur ${SIDE_LABELS[event.side]} (${event.total})`
    }
    case 'steal':
      return `${seconds} · ${who} vole ${event.amount} ${RESOURCE_LABELS[event.resource]}`
    case 'resource': {
      const verb = event.amount > 0 ? 'gagne' : 'perd'
      return `${seconds} · ${who} : ${SIDE_LABELS[event.side]} ${verb} ${Math.abs(event.amount)} ${RESOURCE_LABELS[event.resource]}`
    }
    case 'stun':
      return `${seconds} · ${who} étourdit ${SIDE_LABELS[event.side]} ${event.ms / 1000} s`
    case 'sacrifice':
      return `${seconds} · ${who} sacrifie ${event.amount} PV`
    case 'burn':
      return `${seconds} · Brûlure : ${event.damage} PV à ${SIDE_LABELS[event.side]}`
    case 'combatEnd':
      return `${seconds} · Fin du combat`
    default:
      return `${seconds} · ${event.type}`
  }
}

function sideOf(event: CombatEvent): 'A' | 'B' {
  return 'side' in event ? event.side : 'A'
}

/** Nom d'un bâtiment posé, d'après son uid (`A-3` → bâtiment de la liste de A). */
export function buildingName(buildingId: string): string {
  return buildingById(buildingId).name
}
