import type { CombatEvent } from '@kingsplot/engine'
import type { Messages } from '@/i18n/messages'

/** Texte d'un événement du journal ; `nameOf` donne le nom d'un bâtiment posé d'après son uid. */
export function describeEvent(
  event: CombatEvent,
  nameOf: (uid: string) => string,
  t: Messages,
): string {
  const { labels } = t
  const log = labels.log
  const seconds = `${(event.tick / 10).toFixed(1)} s`
  const side = (s: 'A' | 'B') => labels.sides[s]
  const resource = (r: keyof typeof labels.resources) => labels.resources[r]
  const who = 'uid' in event && event.uid ? nameOf(event.uid) : side(sideOf(event))
  const line = (() => {
    switch (event.type) {
      case 'hit':
        return log.hit(who, event.hpDamage, event.crit, event.absorbed)
      case 'miss':
        return log.miss(who)
      case 'skipped':
        return log.skipped(who, event.missing.map(resource).join(labels.and))
      case 'heal':
        return log.heal(who, event.amount)
      case 'armor':
        return log.armor(who, event.amount)
      case 'status': {
        const sign = event.delta > 0 ? '+' : ''
        return log.status(
          labels.statuses[event.status],
          `${sign}${event.delta}`,
          side(event.side),
          event.total,
        )
      }
      case 'steal':
        return log.steal(who, event.amount, resource(event.resource))
      case 'resource':
        return log.resource(
          who,
          side(event.side),
          event.amount > 0,
          Math.abs(event.amount),
          resource(event.resource),
        )
      case 'stun':
        return log.stun(who, side(event.side), event.ms / 1000)
      case 'sacrifice':
        return log.sacrifice(who, event.amount)
      case 'burn':
        return log.burn(event.damage, side(event.side))
      case 'combatEnd':
        return log.combatEnd
      default:
        return event.type
    }
  })()
  return `${seconds} · ${line}`
}

function sideOf(event: CombatEvent): 'A' | 'B' {
  return 'side' in event ? event.side : 'A'
}
