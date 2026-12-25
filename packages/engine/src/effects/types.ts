import type { Faction, Resource, Tag } from '../types.js'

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

/** Statuts qui gênent le royaume qui les porte (cibles des effets « retire 1 statut négatif »). */
export const NEGATIVE_STATUSES = ['burn', 'plague', 'siege', 'smoke'] as const satisfies Status[]

/** Désigne un ensemble de bâtiments relativement à la source de l'effet (la source est exclue). */
export interface Selector {
  /**
   * `above` : bâtiments qui occupent une case juste au-dessus de l'empreinte de la source
   * (ligne y − 1).
   */
  area: 'adjacent' | 'radius' | 'sameRow' | 'sameColumn' | 'grid' | 'above'
  /** Pour `area: 'radius'`. */
  radius?: number
  /** Filtre : le bâtiment porte ce tag. */
  tag?: Tag
  /** Filtre : le bâtiment porte au moins un de ces tags. */
  anyTag?: readonly Tag[]
  /** Filtre : le bâtiment est cet ID du tableur. */
  buildingId?: string
  /** Filtre : le bâtiment est un de ces IDs du tableur. */
  buildingIds?: readonly string[]
  /** Filtre : le bâtiment appartient à cette faction. */
  faction?: Faction
  /** Filtre : le bâtiment n'appartient pas à cette faction. */
  notFaction?: Faction
  /** Filtre : le bâtiment remplit cette condition de position. */
  where?: Condition
}

/** Condition de position sur la source de l'effet. */
export type Condition = 'onEdge' | 'fullyOnEdge' | 'onBottomRow'

/** Modificateur de stat d'un bâtiment. Les pourcentages sont des fractions (−0,15 = −15 %). */
export type StatMod =
  | { stat: 'damageFlat'; value: number }
  | { stat: 'damagePct'; value: number }
  /** Bonus de dégâts réservé aux dégâts magiques. */
  | { stat: 'magicDamagePct'; value: number }
  | { stat: 'cooldownPct'; value: number }
  | { stat: 'accuracy'; value: number }
  | { stat: 'critChance'; value: number }
  /** S'ajoute au multiplicateur de critique des règles (×2 + 0,5 = ×2,5). */
  | { stat: 'critMultiplier'; value: number }
  /** Précision en plus sur l'attaque qui suit un raté. */
  | { stat: 'missAccuracy'; value: number }
  /** Production du bâtiment (fixe du tableur et effets) en pourcentage. */
  | { stat: 'productionPct'; value: number }
  /**
   * Réduit le coût par déclenchement d'une ressource. Jamais sous 0, ni sous `min` quand il
   * est donné et que le bâtiment payait cette ressource.
   */
  | { stat: 'costReduction'; resource: Resource; value: number; min?: number }
  /** Drapeaux (valeur > 0 = actif). */
  | { stat: 'payHighestOnly'; value: number }
  | { stat: 'magicCanCrit'; value: number }
  | { stat: 'ignoreSmoke'; value: number }

/** Modificateur du royaume entier (défense, soins, résistances). */
export type KingdomMod =
  | { stat: 'healingPct'; value: number }
  /** Retiré des dégâts de chaque attaque ennemie (avant Armure). */
  | { stat: 'incomingDamageFlat'; value: number }
  /** L'Armure absorbe aussi les dégâts magiques. */
  | { stat: 'armorBlocksMagic'; value: number }
  /** Part des charges ennemies de ce statut qui ne s'appliquent pas (0,5 = −50 %). */
  | { stat: 'statusResist'; status: Status; value: number }
  /** Part du cooldown déjà chargée au début du combat (0,5 = à moitié). */
  | { stat: 'startCharge'; value: number }

/** Action ponctuelle (début de combat, déclenchement, frappe, critique, raté). */
export type Action =
  | { type: 'applyStatus'; status: Status; amount: number; target: 'self' | 'enemy' }
  | { type: 'gainArmor'; amount: number }
  | { type: 'heal'; amount: number }
  | { type: 'stealResource'; resource: Resource; amount: number }
  /** Détruit une partie du stock ennemi d'une ressource. */
  | { type: 'drainResource'; resource: Resource; amount: number }
  /** Gagne (ou perd, si négatif) une ressource. */
  | { type: 'gainResource'; resource: Resource; amount: number }
  /** Gagne un pourcentage du stock actuel d'une ressource. */
  | { type: 'gainResourcePct'; resource: Resource; pct: number }
  /** Échange `amount` de la ressource la plus abondante contre la plus rare. */
  | { type: 'exchange'; amount: number }
  /**
   * Retire des charges d'un statut sur son propre royaume. `negative` vise le statut négatif
   * le plus chargé ; `all` retire toutes ses charges.
   */
  | { type: 'cleanse'; status: Status | 'negative'; charges: number | 'all' }
  /** Tirage : `success` avec la probabilité `p`, sinon `failure`. */
  | { type: 'chance'; p: number; success: readonly Action[]; failure?: readonly Action[] }
  /** Étourdit le royaume ennemi (ses cooldowns s'arrêtent). */
  | { type: 'stun'; ms: number }
  /** Soigne d'autant que les dégâts infligés aux PV par la frappe (× `pct`). */
  | { type: 'lifesteal'; pct: number }
  /** Inflige des dégâts à son propre royaume (ignorent l'Armure). */
  | { type: 'sacrifice'; amount: number }
  /** Le prochain bâtiment désigné qui frappe inflige `amount` dégâts de plus. */
  | { type: 'empower'; target: Selector; amount: number }
  /** Déclenche immédiatement les bâtiments Actifs désignés. */
  | { type: 'triggerBuildings'; target: Selector }
  /** Le bâtiment récupère une fraction de son cooldown. */
  | { type: 'refundCooldown'; fraction: number }
  /** Le bâtiment frappe une seconde fois (sans relancer ses effets sur critique). */
  | { type: 'extraAttack' }

/**
 * Mise à l'échelle optionnelle : la valeur est multipliée par le nombre de bâtiments
 * désignés par `per` (plafonné à `max`), ou par le nombre de tags différents de la grille
 * avec `perDistinctTag`, et n'est appliquée que si `when` est vrai.
 */
export interface Scaling {
  when?: Condition
  per?: Selector
  /** Avec `per` : compte les cases des Bosquets (leur taille) au lieu des bâtiments. */
  perCell?: boolean
  /** Multiplie par la taille de la source (Bosquet). */
  bySize?: boolean
  perDistinctTag?: boolean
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
  /** Modifie le royaume entier. */
  | ({ kind: 'kingdom'; mod: KingdomMod } & Scaling)
  /** Ajoute des PV max au royaume. */
  | ({ kind: 'maxHp'; value: number } & Scaling)
  /** Augmente le stock maximal d'une ressource. */
  | ({ kind: 'maxStock'; resource: Resource; value: number } & Scaling)
  /** Production supplémentaire, par seconde (négative pour une pénalité). */
  | ({ kind: 'production'; resource: Resource; perSecond: number } & Scaling)
  /** Action au début du combat. */
  | ({ kind: 'combatStart'; action: Action } & Scaling)
  /** Action à chaque déclenchement payé (attaque ou non). */
  | ({ kind: 'onTrigger'; action: Action } & Scaling)
  /** Action à chaque frappe qui touche (« à chaque frappe »). */
  | ({ kind: 'onHit'; action: Action } & Scaling)
  /** Action à chaque critique du bâtiment. */
  | { kind: 'onCrit'; action: Action }
  /** Action à chaque raté du bâtiment. */
  | { kind: 'onMiss'; action: Action }
  /** Action quand une attaque ennemie critique contre ce royaume. */
  | { kind: 'onEnemyCrit'; action: Action }
  /**
   * Nature des dégâts : magiques (ne ratent jamais, ignorent l'Armure), ignorent l'Armure,
   * ou n'en comptent qu'une partie (`armorPierce` : 0,5 = ignore 50 %).
   */
  | { kind: 'damageType'; magic?: boolean; ignoreArmor?: boolean; armorPierce?: number }
  /** Critique en plus contre un ennemi qui porte ce statut. */
  | { kind: 'critVsStatus'; status: Status; value: number }
  /** Dégâts en plus par charge de ce statut sur l'ennemi. */
  | { kind: 'damagePerEnemyStatus'; status: Status; value: number }
  /** La première frappe du combat est un critique garanti. */
  | { kind: 'firstHitCrits' }
  /** Le bâtiment est inactif (aucun effet, aucune stat) si la condition n'est pas remplie. */
  | { kind: 'requires'; when?: Condition; per?: Selector }
  /** Les effets passifs des bâtiments désignés s'appliquent une fois de plus. */
  | { kind: 'echo'; target: Selector }

export type EffectLibrary = Readonly<Record<string, readonly Effect[]>>

/**
 * Effet appliqué au royaume entier sans bâtiment source (reliques). Les sélecteurs ne peuvent
 * viser que la grille entière.
 */
export type GlobalEffect = Extract<
  Effect,
  { kind: 'aura' | 'kingdom' | 'maxHp' | 'maxStock' | 'production' | 'combatStart' }
>
