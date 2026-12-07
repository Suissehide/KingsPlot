import type { Building } from '@kingsplot/data'
import type { Locale } from '@/i18n'

/*
 * Range le texte d'effet d'un bâtiment pour la fiche de survol. Le tableur écrit l'effet en une
 * phrase (« Début de combat : +3 Moral global, +1 par Chapelle de la grille ; +6 PV max. ») qui
 * répète des chiffres déjà affichés ailleurs sur la fiche : PV max, Armure et Soin en tuiles,
 * production en section, déclenchement dans l'en-tête. On découpe la phrase en propositions,
 * on retire ce qui fait doublon et on sépare les bonus de position du reste.
 *
 * Le texte vient de la feuille Traductions (FR et EN) : les motifs reconnus sont ceux des deux
 * langues. Une proposition qu'aucun motif ne reconnaît est gardée telle quelle.
 */

/** Zone que désigne un bonus de position (glyphe 3×3 de la fiche). */
export type BonusArea =
  | 'adjacent'
  | 'radius'
  | 'row'
  | 'column'
  | 'above'
  | 'grid'
  | 'edge'
  | 'bottomRow'

export interface EffectLine {
  text: string
  /** Moment propre à cette ligne quand il diffère du déclenchement du bâtiment. */
  when?: string
  /** Zone du bonus de position ; absente pour un effet sans condition de placement. */
  area?: BonusArea
}

export interface EffectLines {
  effects: EffectLine[]
  bonuses: EffectLine[]
}

type Stats = Pick<Building, 'trigger' | 'cooldown' | 'heal' | 'armor' | 'maxHp' | 'production'>

interface Lang {
  /** Préfixe de moment : groupe 1 = libellé, groupe 2 = secondes pour « toutes les N s ». */
  moment: RegExp
  combatStart: RegExp
  stat: { maxHp: RegExp; heal: RegExp; armor: RegExp }
  /** Unité à rappeler quand un bonus chiffré suit une stat retirée (« +2 par … »). */
  unit: { maxHp: string; heal: string; armor: string }
  /** « et » / « and » : ce qui suit une stat retirée reste un effet. */
  and: RegExp
  produces: RegExp
  perSecond: RegExp
  resources: Record<string, string>
  /** Mots qui font d'une proposition un bonus de position. */
  positional: RegExp
  /** « par » / « per » : « +3 Moral, +1 par Chapelle » se coupe en effet + bonus. */
  per: string
  areas: [BonusArea, RegExp][]
}

const NUM = String.raw`(\d+(?:[.,]\d+)?)`

const LANGS: Record<Locale, Lang> = {
  fr: {
    moment: new RegExp(String.raw`^(début de combat|toutes les ${NUM} s)\s*:\s*`, 'i'),
    combatStart: /^début de combat$/i,
    stat: {
      maxHp: new RegExp(String.raw`^\+${NUM} PV max`, 'i'),
      heal: new RegExp(`^Soigne ${NUM} PV`, 'i'),
      armor: new RegExp(String.raw`^\+${NUM} Armure`, 'i'),
    },
    unit: { maxHp: 'PV max', heal: 'Soin', armor: 'Armure' },
    and: /^ et /,
    produces: /^Produit de la nourriture( pendant le combat)?$/i,
    perSecond: new RegExp(String.raw`^\+${NUM} (\p{L}+)/s$`, 'u'),
    resources: { Nourriture: 'food', Or: 'gold', Bois: 'wood', Pierre: 'stone' },
    positional: /adjacent|rayon|grille|(?<!\p{L})ligne|colonne|rangée|(?<!\p{L})bord|au-dessus/iu,
    per: 'par',
    areas: [
      ['above', /au-dessus/i],
      ['column', /colonne/i],
      ['row', /même ligne|de la ligne/i],
      ['bottomRow', /rangée du bas/i],
      ['edge', /(?<!\p{L})bord/iu],
      ['radius', /rayon/i],
      ['adjacent', /adjacent/i],
      ['grid', /grille/i],
    ],
  },
  en: {
    moment: new RegExp(String.raw`^(combat start|every ${NUM} s)\s*:\s*`, 'i'),
    combatStart: /^combat start$/i,
    stat: {
      maxHp: new RegExp(String.raw`^\+${NUM} max HP`, 'i'),
      heal: new RegExp(`^Heals ${NUM} HP`, 'i'),
      armor: new RegExp(String.raw`^\+${NUM} Armor`, 'i'),
    },
    unit: { maxHp: 'max HP', heal: 'Heal', armor: 'Armor' },
    and: /^ and /,
    produces: /^Produces food( during combat)?$/i,
    perSecond: new RegExp(String.raw`^\+${NUM} (\p{L}+)/s$`, 'u'),
    resources: { Food: 'food', Gold: 'gold', Wood: 'wood', Stone: 'stone' },
    positional: /\b(adjacent|radius|grid|row|column|edge|above)\b/i,
    per: 'per',
    areas: [
      ['above', /directly above/i],
      ['column', /column/i],
      ['row', /\bsame row\b|\bin the row\b/i],
      ['bottomRow', /bottom row/i],
      ['edge', /edge/i],
      ['radius', /radius/i],
      ['adjacent', /adjacent/i],
      ['grid', /grid/i],
    ],
  },
}

const num = (s: string) => Number(s.replace(',', '.'))
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Découpe aux « ; » et aux fins de phrase, sans couper « 0,5 » ni « 2.5 ». */
function clauses(text: string): string[] {
  return text
    .split(/\s*;\s*|\.\s+(?=\p{Lu})/u)
    .map((c) => c.trim().replace(/\.$/, ''))
    .filter(Boolean)
}

/**
 * Retire une stat déjà en tuile au début de la proposition. Renvoie ce qu'il en reste (chaîne
 * vide si tout faisait doublon), ou `undefined` si la proposition ne commence pas par une stat
 * affichée.
 */
function stripStat(body: string, b: Stats, lang: Lang): string | undefined {
  for (const key of ['maxHp', 'heal', 'armor'] as const) {
    const value = b[key]
    if (value === null) continue
    // Libellé facultatif devant la stat (« Forge : +2 Armure »), s'il ne désigne pas d'autres bâtiments
    const label = body.match(/^([^:]+?)\s*:\s*(.*)$/)
    const candidates = [body]
    if (label && !lang.positional.test(label[1] ?? '')) candidates.push(label[2] ?? '')
    for (const c of candidates) {
      const m = c.match(lang.stat[key])
      if (!m || num(m[1] ?? '') !== value) continue
      const rest = c.slice(m[0].length)
      if (rest === '') return ''
      // « +8 Armure, +2 par bâtiment… » : le bonus garde son unité
      const comma = rest.match(/^,\s*\+(\S+)\s+(.*)$/)
      if (comma) return `+${comma[1]} ${lang.unit[key]} ${comma[2]}`
      const and = rest.match(lang.and)
      if (and) return capitalize(rest.slice(and[0].length))
    }
  }
  return undefined
}

function isProduced(body: string, b: Stats, lang: Lang): boolean {
  if (b.production.length === 0) return false
  if (lang.produces.test(body)) return true
  const m = body.match(lang.perSecond)
  if (!m) return false
  const resource = lang.resources[m[2] ?? '']
  return b.production.some((p) => p.resource === resource && p.perSecond === num(m[1] ?? ''))
}

function areaOf(text: string, lang: Lang): BonusArea | undefined {
  if (!lang.positional.test(text)) return undefined
  return lang.areas.find(([, re]) => re.test(text))?.[0] ?? 'adjacent'
}

/** « +3 Moral global, +1 par Chapelle de la grille » → « +3 Moral global » et « +1 Moral global par … ». */
function splitScaling(body: string, lang: Lang): [string, string] | undefined {
  const m = body.match(
    new RegExp(String.raw`^(\+\S+)\s+([^,:]+?),\s*\+(\S+)\s+${lang.per}\s+(.*)$`),
  )
  if (!m) return undefined
  return [`${m[1]} ${m[2]}`, `+${m[3]} ${m[2]} ${lang.per} ${m[4]}`]
}

export function effectLines(text: string, b: Stats, locale: Locale): EffectLines {
  const lang = LANGS[locale]
  const effects: EffectLine[] = []
  const bonuses: EffectLine[] = []
  for (const clause of clauses(text)) {
    let body = clause
    let when: string | undefined
    const m = body.match(lang.moment)
    if (m) {
      body = body.slice(m[0].length)
      const label = m[1] ?? ''
      const own =
        (b.trigger === 'combatStart' && lang.combatStart.test(label)) ||
        (m[2] !== undefined && b.cooldown !== null && num(m[2]) === b.cooldown)
      if (!own) when = capitalize(label)
    }
    const stripped = stripStat(body, b, lang)
    if (stripped !== undefined) body = stripped
    if (body === '' || isProduced(body, b, lang)) continue
    const parts = (stripped === undefined && splitScaling(body, lang)) || [body]
    for (const part of parts) {
      const line: EffectLine = { text: capitalize(part) }
      if (when) line.when = when
      const area = areaOf(part, lang)
      if (area) bonuses.push({ ...line, area })
      else effects.push(line)
    }
  }
  return { effects, bonuses }
}
