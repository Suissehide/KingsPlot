import type { CombatEvent, KingdomSnapshot, Side } from '@kingsplot/engine'
import type { Cue, CueOptions } from '@/lib/sfx'

export interface SoundCue extends CueOptions {
  cue: Cue
}

/** Le joueur à gauche, l'adversaire à droite (comme à l'écran). */
const PAN: Record<Side, number> = { A: -0.45, B: 0.45 }
const other = (side: Side): Side => (side === 'A' ? 'B' : 'A')

/**
 * Bruitages d'une tranche du journal de combat. Un même bruitage du même côté n'est joué qu'une
 * fois par tranche (le plus fort l'emporte) : en ×4, dix flèches deviennent une volée, pas un
 * mur de bruit. `kingdoms` sert à doser la force d'un coup selon les PV de la cible.
 */
export function combatCues(
  events: readonly CombatEvent[],
  kingdoms: Record<Side, KingdomSnapshot>,
  playerSide: Side = 'A',
): SoundCue[] {
  const cues = new Map<string, SoundCue>()
  const add = (cue: Cue, side: Side, intensity = 0.5) => {
    const key = `${cue}-${side}`
    const prev = cues.get(key)
    if (!prev || (prev.intensity ?? 0) < intensity) {
      cues.set(key, { cue, pan: PAN[side], intensity })
    }
  }

  for (const event of events) {
    switch (event.type) {
      case 'hit': {
        const target = other(event.side)
        if (event.hpDamage + event.absorbed <= 0) break
        // Force : part des PV max de la cible emportée par le coup
        const share = (event.hpDamage + event.absorbed) / Math.max(1, kingdoms[target].maxHp)
        const intensity = Math.min(1, 0.3 + share * 12)
        if (event.crit) add('crit', target, intensity)
        else if (event.magic) add('magic', target, intensity)
        else add('hit', target, intensity)
        if (event.absorbed > 0 && event.hpDamage === 0) add('armor', target, 0.5)
        break
      }
      case 'miss':
        add('miss', other(event.side))
        break
      case 'heal':
        if (event.amount > 0) add('heal', event.side)
        break
      case 'armor':
        if (event.amount > 0) add('armor', event.side)
        break
      case 'burn':
        if (event.damage > 0) add('burn', event.side)
        break
      case 'stun':
        add('stun', event.side)
        break
      case 'steal':
        if (event.amount > 0) add('steal', event.side)
        break
      case 'sacrifice':
        if (event.amount > 0) add('hit', event.side, 0.4)
        break
      case 'skipped':
        // Seul le joueur entend ses propres tours manqués : c'est une information pour lui
        if (event.side === playerSide) add('skipped', event.side, 0.3)
        break
      case 'combatEnd':
        if (event.reason === 'ko' && event.winner !== 'draw') add('ko', other(event.winner), 1)
        break
    }
  }
  return [...cues.values()]
}

/** Fanfare de fin selon le vainqueur, vu du joueur. */
export function verdictCue(winner: Side | 'draw', playerSide: Side = 'A'): Cue {
  return winner === 'draw' ? 'draw' : winner === playerSide ? 'victory' : 'defeat'
}
