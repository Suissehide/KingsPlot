import { type CombatEvent, DEFAULT_RULES, type KingdomSnapshot, type Side } from '@kingsplot/engine'
import type { Cue, CueOptions } from '@/lib/sfx'
import { buildingById } from './catalog'

export interface SoundCue extends CueOptions {
  cue: Cue
}

/** Bruitages d'attaque, par famille d'armes. */
export type Weapon = Extract<
  Cue,
  'bow' | 'bolt' | 'blade' | 'charge' | 'boulder' | 'cannon' | 'arcane' | 'spectre' | 'trunk'
>

/** Bâtiments dont l'arme ne se devine pas à leurs tags. */
export const WEAPONS: Readonly<Record<string, Weapon>> = {
  B14: 'charge', // Stable
  B16: 'bolt', // Ballista Tower
  B36: 'charge', // Jousting Lists
  B46: 'blade', // Royal Guardhouse
  B62: 'bow', // Bowyer
  B75: 'bolt', // Crossbow Tower
  B76: 'bow', // Fletcher
  B80: 'bow', // Archery Range
  B81: 'blade', // Assassins' Guild
  B84: 'bow', // Royal Archers
  B85: 'charge', // Royal Lancers
  B87: 'cannon', // Thunder Cannon
  B100: 'trunk', // Ancient Treant
  B111: 'blade', // Pikemen Square
  E04: 'bolt', // Arbalest Tower
  E06: 'charge', // Cavalry Barracks
  E07: 'boulder', // War Citadel
  E11: 'bow', // Signal Tower
}

/** Arme d'un bâtiment : celle qu'on lui a donnée, sinon d'après ses tags. */
export function weaponOf(buildingId: string): Weapon {
  const known = WEAPONS[buildingId]
  if (known) return known
  const { tags } = buildingById(buildingId)
  if (tags.includes('siege')) return 'boulder'
  if (tags.includes('arcane')) return 'arcane'
  if (tags.includes('dark')) return 'spectre'
  if (tags.includes('nature') || tags.includes('defense')) return 'bow'
  return 'blade'
}

/** Le joueur à gauche, l'adversaire à droite (comme à l'écran). */
const PAN: Record<Side, number> = { A: -0.45, B: 0.45 }
const other = (side: Side): Side => (side === 'A' ? 'B' : 'A')

/** Part des PV sous laquelle ton royaume vacille. */
const DANGER = 0.25
const BLAZE_TICK = (DEFAULT_RULES.blazeFromSeconds * 1000) / DEFAULT_RULES.tickMs

/**
 * Bruitages d'une tranche du journal de combat. Un même bruitage du même côté n'est joué qu'une
 * fois par tranche (le plus fort l'emporte) : en ×4, dix flèches deviennent une volée, pas un
 * mur de bruit. `kingdoms` est l'état après la tranche ; `buildingOf` donne le bâtiment d'un uid.
 */
export function combatCues(
  events: readonly CombatEvent[],
  kingdoms: Record<Side, KingdomSnapshot>,
  buildingOf: (uid: string) => string | undefined,
  playerSide: Side = 'A',
): SoundCue[] {
  const cues = new Map<string, SoundCue>()
  const add = (cue: Cue, side: Side | 'both', intensity = 0.5) => {
    const key = `${cue}-${side}`
    const prev = cues.get(key)
    if (!prev || (prev.intensity ?? 0) < intensity) {
      cues.set(key, { cue, pan: side === 'both' ? 0 : PAN[side], intensity })
    }
  }
  /** PV perdus par le joueur pendant la tranche. */
  let lost = 0

  for (const event of events) {
    switch (event.type) {
      case 'hit': {
        const target = other(event.side)
        const force = event.hpDamage + event.absorbed
        if (force <= 0) break
        if (target === playerSide) lost += event.hpDamage
        // Force : part des PV max de la cible emportée par le coup
        const intensity = Math.min(1, 0.3 + (force / Math.max(1, kingdoms[target].maxHp)) * 6)
        const id = buildingOf(event.uid)
        add(id ? weaponOf(id) : event.magic ? 'arcane' : 'blade', target, intensity)
        if (event.crit) add('crit', target, intensity)
        if (event.absorbed > 0 && event.hpDamage === 0) add('armor', target)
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
      case 'status':
        if (event.delta <= 0) break
        if (!event.uid) {
          if (event.status === 'burn' && event.tick === BLAZE_TICK) add('blaze', 'both')
        } else if (event.status === 'burn' || event.status === 'plague') {
          add(event.status, event.side)
        } else if (event.status === 'smoke') add('smoke', event.side)
        else if (event.status !== 'siege') add('rally', event.side)
        break
      case 'burn':
        if (event.damage <= 0) break
        if (event.side === playerSide) lost += event.damage
        add('burn', event.side)
        break
      case 'stun':
        add('stun', event.side)
        break
      case 'steal':
        if (event.amount > 0) add('steal', event.side)
        break
      case 'sacrifice':
        if (event.amount > 0) add('spectre', event.side, 0.2)
        break
      case 'skipped':
        // Seul le joueur entend ses propres tours manqués : c'est une information pour lui
        if (event.side === playerSide) add('skipped', event.side)
        break
      case 'combatEnd':
        if (event.reason === 'ko' && event.winner !== 'draw') add('ko', other(event.winner))
        break
    }
  }

  const { hp, maxHp } = kingdoms[playerSide]
  if (hp > 0 && hp <= maxHp * DANGER && hp + lost > maxHp * DANGER) add('danger', 'both')
  return [...cues.values()]
}

/** Fanfare de fin selon le vainqueur, vu du joueur. */
export function verdictCue(winner: Side | 'draw', playerSide: Side = 'A'): Cue {
  return winner === 'draw' ? 'draw' : winner === playerSide ? 'victory' : 'defeat'
}
