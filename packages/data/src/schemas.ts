import { z } from 'zod'
import {
  BuildingShape,
  DecorTarget,
  Faction,
  PlotFaction,
  PlotShape,
  Rarity,
  RelicCategory,
  RelicSource,
  Resource,
  Tag,
  Trigger,
  Unlock,
} from './enums.js'

/**
 * Schémas des données compilées. Les textes `effectText` restent en français :
 * ils sont destinés aux joueurs. Le moteur s'appuie sur les champs structurés
 * et sur sa bibliothèque d'effets indexée par `id` (ARCHITECTURE.md, D-04).
 */

const id = (prefix: string) => z.string().regex(new RegExp(`^${prefix}\\d{2,3}$`))
const name = z.string().trim().min(1)
const text = z.string().trim().min(1)
const price = z.number().int().nonnegative()
const positive = z.number().positive()
const ratio = z.number().min(0).max(1)

export const ResourceAmount = z.strictObject({
  resource: Resource,
  amount: z.number().int().positive(),
})
export type ResourceAmount = z.infer<typeof ResourceAmount>

export const ResourceRate = z.strictObject({
  resource: Resource,
  perSecond: positive,
})
export type ResourceRate = z.infer<typeof ResourceRate>

/** Chiffres communs aux bâtiments et à leurs évolutions. */
const buildingStats = {
  name,
  effectText: text,
  price,
  /** Coût payé à chaque déclenchement (0, 1 ou 2 ressources distinctes). */
  costs: z.array(ResourceAmount).max(2),
  shape: BuildingShape,
  rarity: Rarity,
  faction: Faction,
  tags: z.array(Tag).min(1),
  trigger: Trigger,
  /** En secondes. */
  cooldown: positive.nullable(),
  damageMin: z.number().nonnegative().nullable(),
  damageMax: z.number().nonnegative().nullable(),
  /** Probabilité de toucher, entre 0 et 1. */
  accuracy: ratio.nullable(),
  /** Probabilité de critique, entre 0 et 1. */
  critChance: ratio.nullable(),
  heal: positive.nullable(),
  armor: positive.nullable(),
  maxHp: positive.nullable(),
  /** Production à taux fixe ; les productions conditionnelles restent dans `productionText`. */
  production: z.array(ResourceRate),
  /** Texte brut de la colonne « Production (combat) ». */
  productionText: text.nullable(),
}

export const Building = z
  .strictObject({ id: id('B'), ...buildingStats, unlock: Unlock })
  .superRefine((b, ctx) => {
    if ((b.damageMin === null) !== (b.damageMax === null)) {
      ctx.addIssue({
        code: 'custom',
        message: 'dégâts min et max doivent être renseignés ensemble',
      })
    }
    if (b.damageMin !== null && b.damageMax !== null && b.damageMin > b.damageMax) {
      ctx.addIssue({ code: 'custom', message: 'dégâts min > dégâts max' })
    }
    const costResources = b.costs.map((c) => c.resource)
    if (new Set(costResources).size !== costResources.length) {
      ctx.addIssue({ code: 'custom', message: 'la même ressource apparaît deux fois dans le coût' })
    }
    if (new Set(b.tags).size !== b.tags.length) {
      ctx.addIssue({ code: 'custom', message: 'tag en double' })
    }
  })
export type Building = z.infer<typeof Building>

export const Decor = z.strictObject({
  id: id('A'),
  name,
  effectText: text,
  price,
  rarity: Rarity,
  /** Ce que l'aménagement affecte, pour l'interface (colonne « Affecte »). */
  affects: DecorTarget,
})
export type Decor = z.infer<typeof Decor>

export const Plot = z.strictObject({
  id: id('P'),
  name,
  effectText: text,
  price,
  shape: PlotShape,
  cells: z.number().int().positive(),
  rarity: Rarity,
  faction: PlotFaction,
})
export type Plot = z.infer<typeof Plot>

export const Relic = z.strictObject({
  id: id('R'),
  name,
  effectText: text,
  rarity: Rarity,
  source: RelicSource,
  category: RelicCategory,
})
export type Relic = z.infer<typeof Relic>

export const Modifier = z.strictObject({
  id: id('M'),
  name,
  effectText: text,
  rarity: Rarity,
})
export type Modifier = z.infer<typeof Modifier>

export const Evolution = z.strictObject({
  id: id('E'),
  /** Les deux bâtiments (IDs) qui fusionnent quand ils sont adjacents. */
  ingredients: z.tuple([id('B'), id('B')]),
  ...buildingStats,
  /** Jamais proposée en boutique : on l'obtient par sa recette. */
  unlock: Unlock,
})
export type Evolution = z.infer<typeof Evolution>

/* ------------------------------------------------------------------------ */
/* Événements aléatoires (onglet « Événements », G-18)                      */
/* ------------------------------------------------------------------------ */

/** Statuts qu'un événement peut poser sur son propre royaume (codes `status:<statut>:N`). */
export const EventStatus = z.enum([
  'burn',
  'plague',
  'siege',
  'morale',
  'vigilance',
  'smoke',
  'fervor',
])
export type EventStatus = z.infer<typeof EventStatus>

/** Effet appliqué au(x) prochain(s) combat(s) (`next:<effet>`, `combats3:<effet>`). */
export const EventCombatEffect = z.discriminatedUnion('kind', [
  /** Ressource en plus (ou en moins) au départ du combat. */
  z.strictObject({ kind: z.literal('resource'), resource: Resource, amount: z.number().int() }),
  /** Charges d'un statut sur son propre royaume au départ. */
  z.strictObject({
    kind: z.literal('status'),
    status: EventStatus,
    amount: z.number().int().positive(),
  }),
  /** PV max en plus (ou en moins). */
  z.strictObject({ kind: z.literal('maxHp'), amount: z.number().int() }),
  /** Ces ressources démarrent à 0. */
  z.strictObject({ kind: z.literal('drain'), resources: z.array(Resource).min(1) }),
])
export type EventCombatEffect = z.infer<typeof EventCombatEffect>

/** Effet simple d'un choix d'événement (vocabulaire de la Légende). */
const eventEffectBase = [
  z.strictObject({ type: z.literal('seals'), amount: z.number().int() }),
  z.strictObject({ type: z.literal('lives'), amount: z.number().int() }),
  /** Bâtiment en réserve : tiré selon la rareté, ou un ID précis. */
  z.strictObject({ type: z.literal('building'), rarity: Rarity }),
  z.strictObject({ type: z.literal('building'), buildingId: id('B') }),
  /** Parcelle de cette rareté, offerte, à poser. */
  z.strictObject({ type: z.literal('plot'), rarity: Rarity }),
  /** Relique au choix parmi 3. */
  z.strictObject({ type: z.literal('relic') }),
  z.strictObject({ type: z.literal('levelUp'), mode: z.enum(['random', 'choose']) }),
  z.strictObject({ type: z.literal('modifier'), mode: z.literal('random') }),
  z.strictObject({ type: z.literal('loseBuilding'), which: z.literal('cheapest') }),
  /** Effet de combat pendant `combats` combats (1 = le prochain). */
  z.strictObject({
    type: z.literal('combat'),
    combats: z.number().int().positive(),
    effect: EventCombatEffect,
  }),
  z.strictObject({ type: z.literal('reveal') }),
  z.strictObject({
    type: z.literal('discount'),
    faction: Faction,
    amount: z.number().int().positive(),
  }),
  z.strictObject({ type: z.literal('grove'), cells: z.number().int().positive() }),
  z.strictObject({ type: z.literal('freeRerolls'), count: z.number().int().positive() }),
  z.strictObject({ type: z.literal('elite') }),
] as const
export const EventSimpleEffect = z.union(eventEffectBase)
export type EventSimpleEffect = z.infer<typeof EventSimpleEffect>

export const EventEffect = z.union([
  ...eventEffectBase,
  /** Tirage : `success` avec la probabilité `p`, sinon `failure`. */
  z.strictObject({
    type: z.literal('chance'),
    p: ratio,
    success: z.array(EventSimpleEffect),
    failure: z.array(EventSimpleEffect),
  }),
])
export type EventEffect = z.infer<typeof EventEffect>

export const EventChoice = z.strictObject({
  /** Libellé du choix (français). */
  label: text,
  /** Effets dans l'ordre ; vide = rien ne se passe (choix sûr). */
  effects: z.array(EventEffect),
  /** Code brut du tableur, pour l'affichage et le débogage. */
  code: z.string(),
})
export type EventChoice = z.infer<typeof EventChoice>

export const GameEvent = z
  .strictObject({
    id: id('V'),
    name,
    faction: PlotFaction,
    minRound: z.number().int().positive(),
    maxRound: z.number().int().positive(),
    /** Poids du tirage parmi les événements possibles. */
    weight: positive,
    /** Situation (français). */
    situation: text,
    choices: z.array(EventChoice).min(2).max(3),
    /** Colonne « Valeur estimée (Sceaux) », pour l'équilibrage. */
    valueText: z.string().nullable(),
  })
  .superRefine((e, ctx) => {
    if (e.minRound > e.maxRound) {
      ctx.addIssue({ code: 'custom', message: 'fenêtre de manches inversée' })
    }
  })
export type GameEvent = z.infer<typeof GameEvent>

export const locales = ['fr', 'en'] as const
export const Locale = z.enum(locales)
export type Locale = z.infer<typeof Locale>

/** Un texte dans chaque langue de l'interface. */
export const LocalizedText = z.strictObject({ fr: text, en: text })
export type LocalizedText = z.infer<typeof LocalizedText>

/**
 * Textes d'un contenu dans les deux langues (onglet « Traductions ») : nom,
 * effet et, pour les bâtiments, texte de production. Indexé par ID.
 */
export const ContentText = z.strictObject({
  name: LocalizedText,
  effect: LocalizedText,
  production: LocalizedText.optional(),
})
export type ContentText = z.infer<typeof ContentText>

export const GameData = z.strictObject({
  buildings: z.array(Building),
  decor: z.array(Decor),
  plots: z.array(Plot),
  relics: z.array(Relic),
  modifiers: z.array(Modifier),
  evolutions: z.array(Evolution),
  events: z.array(GameEvent),
  texts: z.record(z.string(), ContentText),
})
export type GameData = z.infer<typeof GameData>
