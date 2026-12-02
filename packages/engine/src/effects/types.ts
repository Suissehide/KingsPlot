import type { Resource, Tag } from '../types.js'

export const STATUSES = [
  'burn',
  'plague',
  'siege',
  'morale',
  'vigilance',
  'smoke',
  'fervor',
] as const
export type Status = (typeof STATUSES)[number]

/** Désigne un ensemble de bâtiments relativement à la source de l'effet (la source est exclue). */
export interface Selector {
  area: 'adjacent' | 'radius' | 'sameRow' | 'sameColumn' | 'grid'
  /** Pour `area: 'radius'`. */
  radius?: number
  /** Filtre : le bâtiment porte ce tag. */
  tag?: Tag
  /** Filtre : le bâtiment est cet ID du tableur. */
  buildingId?: string
}

/** Condition de position sur la source de l'effet. */
export type Condition = 'onEdge' | 'fullyOnEdge' | 'onBottomRow'

/** Modificateur de stat d'un bâtiment Actif. Les pourcentages sont des fractions (−0,15 = −15 %). */
export type StatMod =
  | { stat: 'damageFlat'; value: number }
  | { stat: 'damagePct'; value: number }
  | { stat: 'cooldownPct'; value: number }
  | { stat: 'accuracy'; value: number }
  | { stat: 'critChance'; value: number }
  /** Réduit le coût par déclenchement d'une ressource (jamais sous 0). */
  | { stat: 'costReduction'; resource: Resource; value: number }

/** Action ponctuelle (début de combat, déclenchement, frappe). */
export type Action =
  | { type: 'applyStatus'; status: Status; amount: number; target: 'self' | 'enemy' }
  | { type: 'gainArmor'; amount: number }
  | { type: 'heal'; amount: number }
  | { type: 'stealResource'; resource: Resource; amount: number }

/**
 * Mise à l'échelle optionnelle : la valeur est multipliée par le nombre de bâtiments
 * désignés par `per` (plafonné à `max`), et n'est appliquée que si `when` est vrai.
 */
export interface Scaling {
  when?: Condition
  per?: Selector
  max?: number
}

/**
 * Effet paramétré, déclaré par ID de bâtiment dans la bibliothèque (D-04). Les stats
 * génériques (cooldown, dégâts, soin, Armure, PV max, coûts, production fixe) viennent du
 * tableur ; seuls les effets du texte « Effet » sont déclarés ici.
 */
export type Effect =
  /** Modifie les stats des bâtiments désignés par `target`. */
  | ({ kind: 'aura'; target: Selector; mod: StatMod } & Scaling)
  /** Modifie les stats de la source elle-même. */
  | ({ kind: 'selfMod'; mod: StatMod } & Scaling)
  /** Ajoute des PV max au royaume. */
  | ({ kind: 'maxHp'; value: number } & Scaling)
  /** Production supplémentaire, par seconde. */
  | ({ kind: 'production'; resource: Resource; perSecond: number } & Scaling)
  /** Action au début du combat. */
  | ({ kind: 'combatStart'; action: Action } & Scaling)
  /** Action à chaque déclenchement payé (attaque ou non). */
  | { kind: 'onTrigger'; action: Action }
  /** Action à chaque frappe qui touche (« à chaque frappe »). */
  | { kind: 'onHit'; action: Action }
  /** Nature des dégâts : magiques (ne ratent jamais, ignorent l'Armure) ou ignorent l'Armure. */
  | { kind: 'damageType'; magic?: boolean; ignoreArmor?: boolean }

export type EffectLibrary = Readonly<Record<string, readonly Effect[]>>
