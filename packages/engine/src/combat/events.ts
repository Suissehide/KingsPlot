import type { Status } from '../effects/types.js'
import type { Resource } from '../types.js'

export type Side = 'A' | 'B'

export interface KingdomSnapshot {
  hp: number
  maxHp: number
  armor: number
  /** Stocks en unités (arrondis au centième). */
  resources: Record<Resource, number>
  statuses: Record<Status, number>
  stunMs: number
}

/**
 * Journal de combat. `tick` est le numéro de tick (× tickMs pour le temps) ; `side` est le
 * royaume concerné (la source pour une action, la cible pour un dégât subi).
 */
export type CombatEvent =
  | { type: 'combatStart'; tick: 0; kingdoms: Record<Side, KingdomSnapshot> }
  | { type: 'trigger'; tick: number; side: Side; uid: string }
  | { type: 'skipped'; tick: number; side: Side; uid: string; missing: Resource[] }
  | { type: 'miss'; tick: number; side: Side; uid: string }
  | {
      type: 'hit'
      tick: number
      side: Side
      uid: string
      crit: boolean
      magic: boolean
      /** Dégâts après bonus et critique, avant Armure. */
      damage: number
      absorbed: number
      hpDamage: number
    }
  | { type: 'heal'; tick: number; side: Side; uid: string; amount: number }
  | { type: 'armor'; tick: number; side: Side; uid: string; amount: number }
  | {
      type: 'status'
      tick: number
      /** Royaume qui reçoit les charges. */
      side: Side
      /** Bâtiment source (absent pour une décroissance). */
      uid?: string
      status: Status
      delta: number
      total: number
    }
  | {
      type: 'steal'
      tick: number
      side: Side
      uid: string
      resource: Resource
      amount: number
    }
  | { type: 'burn'; tick: number; side: Side; damage: number }
  /** Ressource gagnée (ou perdue, si négative) par le royaume `side`. */
  | {
      type: 'resource'
      tick: number
      side: Side
      uid: string
      resource: Resource
      amount: number
    }
  /** Le royaume `side` est étourdi `ms` millisecondes par le bâtiment ennemi `uid`. */
  | { type: 'stun'; tick: number; side: Side; uid: string; ms: number }
  /** Le royaume `side` sacrifie des PV. */
  | { type: 'sacrifice'; tick: number; side: Side; uid: string; amount: number }
  | { type: 'snapshot'; tick: number; kingdoms: Record<Side, KingdomSnapshot> }
  | {
      type: 'combatEnd'
      tick: number
      winner: Side | 'draw'
      reason: 'ko' | 'timeout'
      kingdoms: Record<Side, KingdomSnapshot>
    }
