import type { z } from 'zod'
import {
  decorTargetFromSheet,
  factionFromSheet,
  plotFactionFromSheet,
  type Rarity,
  rarityFromSheet,
  relicCategoryFromSheet,
  relicSourceFromSheet,
  resourceFromSheet,
  shapeCells,
  tagFromSheet,
  triggerFromSheet,
  unlockFromSheet,
} from './enums.js'
import { parseEventEffects } from './event-effects.js'
import {
  Building,
  type ContentText,
  Decor,
  Evolution,
  type GameData,
  GameEvent,
  Modifier,
  Plot,
  Relic,
  type ResourceAmount,
  type ResourceRate,
} from './schemas.js'

/**
 * Compilation du tableur de contenu vers les données du jeu.
 *
 * Fonction pure : elle reçoit les onglets sous forme de lignes (la première
 * ligne contient les en-têtes) et renvoie les données validées, les erreurs
 * (bloquantes) et les avertissements (incohérences à signaler, non bloquantes).
 * La lecture du fichier xlsx se fait dans `scripts/build-data.ts`.
 */

export type Cell = string | number | boolean | null | undefined
export type SheetRows = readonly (readonly Cell[])[]
export type Workbook = Readonly<Record<string, SheetRows>>

export type IssueLevel = 'error' | 'warning' | 'note'
export interface Issue {
  level: IssueLevel
  sheet: string
  /** ID de la ligne concernée, ou numéro de ligne Excel si l'ID manque. */
  ref?: string
  message: string
}

export interface CompileResult {
  /** `null` s'il y a au moins une erreur. */
  data: GameData | null
  issues: Issue[]
}

export const SHEETS = {
  buildings: 'Bâtiments',
  decor: 'Aménagements',
  plots: 'Terrains',
  relics: 'Reliques',
  modifiers: 'Modificateurs',
  evolutions: 'Évolutions',
  events: 'Événements',
  legend: 'Légende',
  translations: 'Traductions',
} as const

class Issues {
  readonly list: Issue[] = []
  add(level: IssueLevel, sheet: string, ref: string | undefined, message: string) {
    this.list.push(ref === undefined ? { level, sheet, message } : { level, sheet, ref, message })
  }
  get hasErrors() {
    return this.list.some((i) => i.level === 'error')
  }
}

/** Lecture d'une ligne par nom de colonne, avec conversions et erreurs localisées. */
class Row {
  constructor(
    private readonly issues: Issues,
    readonly sheet: string,
    readonly ref: string,
    private readonly cells: readonly Cell[],
    private readonly columns: ReadonlyMap<string, number>,
  ) {}

  private raw(column: string): Cell {
    const index = this.columns.get(column)
    return index === undefined ? undefined : this.cells[index]
  }

  private error(column: string, message: string) {
    this.issues.add('error', this.sheet, this.ref, `colonne « ${column} » : ${message}`)
  }

  optStr(column: string): string | null {
    const value = this.raw(column)
    if (value === null || value === undefined) return null
    const s = String(value).trim()
    return s === '' ? null : s
  }

  str(column: string): string {
    const s = this.optStr(column)
    if (s === null) this.error(column, 'valeur manquante')
    return s ?? ''
  }

  optNum(column: string): number | null {
    const value = this.raw(column)
    if (value === null || value === undefined) return null
    if (typeof value === 'number') return value
    if (typeof value === 'string' && value.trim() === '') return null
    this.error(column, `nombre attendu, trouvé « ${String(value)} »`)
    return null
  }

  num(column: string): number {
    const n = this.optNum(column)
    if (n === null) {
      if (this.optStr(column) === null) this.error(column, 'valeur manquante')
      return Number.NaN
    }
    return n
  }

  enumOf<T>(column: string, table: Readonly<Record<string, T>>): T {
    const s = this.str(column)
    return this.lookup(column, s, table)
  }

  optEnumOf<T>(column: string, table: Readonly<Record<string, T>>): T | null {
    const s = this.optStr(column)
    return s === null ? null : this.lookup(column, s, table)
  }

  listOf<T>(column: string, table: Readonly<Record<string, T>>): T[] {
    const s = this.str(column)
    return s
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part !== '')
      .map((part) => this.lookup(column, part, table))
  }

  private lookup<T>(column: string, value: string, table: Readonly<Record<string, T>>): T {
    if (Object.hasOwn(table, value)) return table[value] as T
    if (value !== '') {
      this.error(
        column,
        `valeur inconnue « ${value} » (attendu : ${Object.keys(table).join(', ')})`,
      )
    }
    return value as T
  }
}

function readSheet(
  workbook: Workbook,
  sheet: string,
  required: readonly string[],
  issues: Issues,
): Row[] {
  const rows = workbook[sheet]
  if (rows === undefined) {
    issues.add('error', sheet, undefined, 'onglet introuvable')
    return []
  }
  const header = rows[0] ?? []
  const columns = new Map<string, number>()
  header.forEach((cell, index) => {
    if (typeof cell === 'string' && cell.trim() !== '') columns.set(cell.trim(), index)
  })
  const missing = required.filter((column) => !columns.has(column))
  for (const column of missing)
    issues.add('error', sheet, undefined, `colonne « ${column} » absente`)
  if (missing.length > 0) return []

  const result: Row[] = []
  rows.slice(1).forEach((cells, index) => {
    const isEmpty = cells.every((c) => c === null || c === undefined || String(c).trim() === '')
    if (isEmpty) return
    const idIndex = columns.get('ID')
    const idCell = idIndex === undefined ? undefined : cells[idIndex]
    const ref =
      idCell !== null && idCell !== undefined && String(idCell).trim() !== ''
        ? String(idCell).trim()
        : `ligne ${index + 2}`
    result.push(new Row(issues, sheet, ref, cells, columns))
  })
  return result
}

function validate<S extends z.ZodType>(
  schema: S,
  value: unknown,
  row: Row,
  issues: Issues,
): z.infer<S> | null {
  const parsed = schema.safeParse(value)
  if (parsed.success) return parsed.data
  for (const issue of parsed.error.issues) {
    const path = issue.path.length > 0 ? `${issue.path.join('.')} : ` : ''
    issues.add('error', row.sheet, row.ref, `${path}${issue.message}`)
  }
  return null
}

function checkUnique<T>(
  items: readonly T[],
  key: (item: T) => string,
  label: string,
  sheet: string,
  issues: Issues,
) {
  const seen = new Set<string>()
  for (const item of items) {
    const k = key(item)
    if (seen.has(k)) issues.add('error', sheet, k, `${label} en double`)
    seen.add(k)
  }
}

const RESOURCE_PATTERN = Object.keys(resourceFromSheet).join('|')
const FIXED_RATE = new RegExp(`^\\+(\\d+(?:[.,]\\d+)?) (${RESOURCE_PATTERN})/s$`)

/**
 * Lit « +0,3 Or/s, +0,2 Pierre/s » en taux fixes. Renvoie `null` si le texte
 * décrit autre chose (taux conditionnel, par déclenchement, plafond…).
 */
export function parseFixedProduction(text: string): ResourceRate[] | null {
  const parts = text.split(/,\s*(?=\+)/).map((p) => p.trim())
  const rates: ResourceRate[] = []
  for (const part of parts) {
    const match = FIXED_RATE.exec(part)
    if (match === null) return null
    const [, amount, resource] = match
    rates.push({
      resource: resourceFromSheet[resource as string] as ResourceRate['resource'],
      perSecond: Number((amount as string).replace(',', '.')),
    })
  }
  return rates
}

/** Lit « Commun 2–4 · Rare 4–7 · … » dans l'onglet Légende (Rareté / Prix). */
function readPriceRanges(
  workbook: Workbook,
  issues: Issues,
): Partial<Record<Rarity, readonly [number, number]>> {
  const ranges: Partial<Record<Rarity, readonly [number, number]>> = {}
  const rows = readSheet(workbook, SHEETS.legend, ['Catégorie', 'Terme', 'Définition'], issues)
  const row = rows.find((r) => r.optStr('Catégorie') === 'Rareté' && r.optStr('Terme') === 'Prix')
  const definition = row?.optStr('Définition')
  if (definition == null) {
    issues.add('note', SHEETS.legend, undefined, 'fourchettes de prix par rareté introuvables')
    return ranges
  }
  for (const match of definition.matchAll(/(\p{L}+)\s+(\d+)\s*[–-]\s*(\d+)/gu)) {
    const rarity = rarityFromSheet[match[1] as string]
    if (rarity !== undefined) ranges[rarity] = [Number(match[2]), Number(match[3])]
  }
  return ranges
}

/** Coûts, déclenchement et stats de combat d'une ligne (onglets Bâtiments et Évolutions). */
function readStats(row: Row, issues: Issues) {
  const costs: ResourceAmount[] = []
  for (const n of [1, 2]) {
    const resource = row.optEnumOf(`Ressource ${n}`, resourceFromSheet)
    const amount = row.optNum(`Coût ${n}`)
    if (resource === null && amount === null) continue
    if (resource === null || amount === null) {
      issues.add('error', row.sheet, row.ref, `Ressource ${n} et Coût ${n} doivent aller ensemble`)
      continue
    }
    costs.push({ resource, amount })
  }
  const productionText = row.optStr('Production (combat)')
  return {
    costs,
    trigger: row.enumOf('Déclenchement', triggerFromSheet),
    cooldown: row.optNum('Cooldown (s)'),
    damageMin: row.optNum('Dégâts min'),
    damageMax: row.optNum('Dégâts max'),
    accuracy: row.optNum('Précision'),
    critChance: row.optNum('Critique'),
    heal: row.optNum('Soin'),
    armor: row.optNum('Armure'),
    maxHp: row.optNum('PV max'),
    production: productionText === null ? [] : (parseFixedProduction(productionText) ?? []),
    productionText,
  }
}

function compileBuildings(workbook: Workbook, issues: Issues) {
  const sheet = SHEETS.buildings
  const rows = readSheet(
    workbook,
    sheet,
    [
      'ID',
      'Nom',
      'Effet',
      'Prix (Sceaux)',
      'Ressource 1',
      'Coût 1',
      'Ressource 2',
      'Coût 2',
      'Forme',
      'Rareté',
      'Faction',
      'Tags',
      'Déclenchement',
      'Cooldown (s)',
      'Dégâts min',
      'Dégâts max',
      'Précision',
      'Critique',
      'Soin',
      'Armure',
      'PV max',
      'Production (combat)',
      'Évolution',
      'Déblocage',
    ],
    issues,
  )
  const buildings: Building[] = []
  const evolutionColumn = new Map<string, string | null>()
  for (const row of rows) {
    const candidate = {
      id: row.str('ID'),
      name: row.str('Nom'),
      effectText: row.str('Effet'),
      price: row.num('Prix (Sceaux)'),
      ...readStats(row, issues),
      shape: row.str('Forme'),
      rarity: row.enumOf('Rareté', rarityFromSheet),
      faction: row.enumOf('Faction', factionFromSheet),
      tags: row.listOf('Tags', tagFromSheet),
      unlock: row.enumOf('Déblocage', unlockFromSheet),
    }
    const building = validate(Building, candidate, row, issues)
    if (building !== null) {
      buildings.push(building)
      evolutionColumn.set(building.id, row.optStr('Évolution'))
    }
  }
  checkUnique(buildings, (b) => b.id, 'ID', sheet, issues)
  checkUnique(buildings, (b) => b.name, 'nom', sheet, issues)
  return { buildings, evolutionColumn }
}

function compileDecor(workbook: Workbook, issues: Issues) {
  const sheet = SHEETS.decor
  const rows = readSheet(
    workbook,
    sheet,
    ['ID', 'Nom', 'Effet', 'Prix (Sceaux)', 'Rareté', 'Affecte'],
    issues,
  )
  const decor: Decor[] = []
  for (const row of rows) {
    const candidate = {
      id: row.str('ID'),
      name: row.str('Nom'),
      effectText: row.str('Effet'),
      price: row.num('Prix (Sceaux)'),
      rarity: row.enumOf('Rareté', rarityFromSheet),
      affects: row.enumOf('Affecte', decorTargetFromSheet),
    }
    const item = validate(Decor, candidate, row, issues)
    if (item !== null) decor.push(item)
  }
  checkUnique(decor, (d) => d.id, 'ID', sheet, issues)
  checkUnique(decor, (d) => d.name, 'nom', sheet, issues)
  return decor
}

function compilePlots(workbook: Workbook, issues: Issues) {
  const sheet = SHEETS.plots
  // L'onglet Terrains titre sa colonne « Name » (les autres onglets : « Nom »).
  const rows = readSheet(
    workbook,
    sheet,
    [
      'ID',
      'Name',
      'Bonus aux bâtiments posés dessus',
      'Prix (Sceaux)',
      'Forme',
      'Cases',
      'Rareté',
      'Faction',
    ],
    issues,
  )
  const plots: Plot[] = []
  for (const row of rows) {
    const candidate = {
      id: row.str('ID'),
      name: row.str('Name'),
      effectText: row.str('Bonus aux bâtiments posés dessus'),
      price: row.num('Prix (Sceaux)'),
      shape: row.str('Forme'),
      cells: row.num('Cases'),
      rarity: row.enumOf('Rareté', rarityFromSheet),
      faction: row.enumOf('Faction', plotFactionFromSheet),
    }
    const plot = validate(Plot, candidate, row, issues)
    if (plot === null) continue
    const expected = shapeCells[plot.shape].length
    if (plot.cells !== expected) {
      issues.add(
        'error',
        sheet,
        plot.id,
        `${plot.cells} cases déclarées pour la forme ${plot.shape} (${expected} attendues)`,
      )
    }
    plots.push(plot)
  }
  checkUnique(plots, (p) => p.id, 'ID', sheet, issues)
  checkUnique(plots, (p) => p.name, 'nom', sheet, issues)
  return plots
}

function compileRelics(workbook: Workbook, issues: Issues) {
  const sheet = SHEETS.relics
  const rows = readSheet(
    workbook,
    sheet,
    ['ID', 'Nom', 'Effet', 'Rareté', 'Source', 'Catégorie'],
    issues,
  )
  const relics: Relic[] = []
  for (const row of rows) {
    const candidate = {
      id: row.str('ID'),
      name: row.str('Nom'),
      effectText: row.str('Effet'),
      rarity: row.enumOf('Rareté', rarityFromSheet),
      source: row.enumOf('Source', relicSourceFromSheet),
      category: row.enumOf('Catégorie', relicCategoryFromSheet),
    }
    const relic = validate(Relic, candidate, row, issues)
    if (relic !== null) relics.push(relic)
  }
  checkUnique(relics, (r) => r.id, 'ID', sheet, issues)
  checkUnique(relics, (r) => r.name, 'nom', sheet, issues)
  return relics
}

function compileModifiers(workbook: Workbook, issues: Issues) {
  const sheet = SHEETS.modifiers
  const rows = readSheet(workbook, sheet, ['ID', 'Nom', 'Effet', 'Rareté'], issues)
  const modifiers: Modifier[] = []
  for (const row of rows) {
    const candidate = {
      id: row.str('ID'),
      name: row.str('Nom'),
      effectText: row.str('Effet'),
      rarity: row.enumOf('Rareté', rarityFromSheet),
    }
    const modifier = validate(Modifier, candidate, row, issues)
    if (modifier !== null) modifiers.push(modifier)
  }
  checkUnique(modifiers, (m) => m.id, 'ID', sheet, issues)
  checkUnique(modifiers, (m) => m.name, 'nom', sheet, issues)
  return modifiers
}

const RARITY_ORDER: readonly Rarity[] = ['common', 'rare', 'epic', 'legendary']

function compileEvolutions(workbook: Workbook, buildings: readonly Building[], issues: Issues) {
  const sheet = SHEETS.evolutions
  const rows = readSheet(
    workbook,
    sheet,
    ['ID', 'Recette', 'Résultat', 'Forme', 'Effet', 'Déclenchement'],
    issues,
  )
  const byName = new Map(buildings.map((b) => [b.name, b]))
  const evolutions: Evolution[] = []
  for (const row of rows) {
    const recipe = row.str('Recette')
    const names = recipe.split('+').map((n) => n.trim())
    const ingredients = names.map((name) => {
      const id = byName.get(name)?.id
      if (id === undefined) {
        issues.add('error', sheet, row.ref, `recette : bâtiment « ${name} » introuvable`)
      }
      return id ?? name
    })
    const parts = names.flatMap((name) => byName.get(name) ?? [])
    if (names.length !== 2) {
      issues.add('error', sheet, row.ref, `recette « ${recipe} » : deux bâtiments attendus`)
    } else if (ingredients[0] === ingredients[1]) {
      issues.add('error', sheet, row.ref, 'recette : deux fois le même bâtiment')
    }
    const candidate = {
      id: row.str('ID'),
      ingredients,
      name: row.str('Résultat'),
      shape: row.str('Forme'),
      effectText: row.str('Effet'),
      ...readStats(row, issues),
      // Le reste se déduit des ingrédients : prix cumulé, tags réunis, une rareté au-dessus.
      price: parts.reduce((sum, b) => sum + b.price, 0),
      tags: [...new Set(parts.flatMap((b) => b.tags))],
      rarity:
        RARITY_ORDER[
          Math.min(3, Math.max(0, ...parts.map((b) => RARITY_ORDER.indexOf(b.rarity))) + 1)
        ],
      faction: parts.find((b) => b.faction !== 'neutral')?.faction ?? 'neutral',
      unlock: 'start',
    }
    const evolution = validate(Evolution, candidate, row, issues)
    if (evolution !== null) evolutions.push(evolution)
  }
  checkUnique(evolutions, (e) => e.id, 'ID', sheet, issues)
  checkUnique(evolutions, (e) => e.name, 'résultat', sheet, issues)
  checkUnique(evolutions, (e) => [...e.ingredients].sort().join('+'), 'recette', sheet, issues)
  return evolutions
}

const CHOICE_COLUMNS = ['A', 'B', 'C'] as const

/**
 * Onglet « Événements » (G-18) : fenêtre de manches « 2–14 », poids, situation et 2 ou 3 choix
 * dont les codes d'effet sont lus selon la Légende. Un code illisible est une erreur.
 */
function compileEvents(workbook: Workbook, buildings: readonly Building[], issues: Issues) {
  const sheet = SHEETS.events
  const rows = readSheet(
    workbook,
    sheet,
    ['ID', 'Nom', 'Nom (FR)', 'Faction', 'Manches', 'Poids', 'Situation', 'Choix A', 'Effet A'],
    issues,
  )
  const known = new Set(buildings.map((b) => b.id))
  const events: GameEvent[] = []
  const frenchNames = new Map<string, string>()
  for (const row of rows) {
    const window = /^(\d+)\s*[–-]\s*(\d+)$/.exec(row.str('Manches'))
    if (window === null) {
      issues.add('error', sheet, row.ref, 'colonne « Manches » : « min–max » attendu')
    }
    const choices = []
    for (const letter of CHOICE_COLUMNS) {
      const label = row.optStr(`Choix ${letter}`)
      const code = row.optStr(`Effet ${letter}`)
      if (label === null) {
        if (code !== null) {
          issues.add('error', sheet, row.ref, `effet ${letter} sans libellé de choix`)
        }
        continue
      }
      const parsed = parseEventEffects(code)
      if (!parsed.ok) {
        issues.add('error', sheet, row.ref, `effet ${letter} : ${parsed.error}`)
        continue
      }
      const flat = parsed.effects.flatMap((e) =>
        e.type === 'chance' ? [...e.success, ...e.failure] : [e],
      )
      for (const e of flat) {
        if (e.type === 'building' && 'buildingId' in e && !known.has(e.buildingId)) {
          issues.add('error', sheet, row.ref, `effet ${letter} : bâtiment ${e.buildingId} inconnu`)
        }
      }
      choices.push({ label, effects: parsed.effects, code: code ?? '—' })
    }
    const candidate = {
      id: row.str('ID'),
      name: row.str('Nom'),
      faction: row.enumOf('Faction', plotFactionFromSheet),
      minRound: window ? Number(window[1]) : Number.NaN,
      maxRound: window ? Number(window[2]) : Number.NaN,
      weight: row.num('Poids'),
      situation: row.str('Situation'),
      choices,
      valueText: row.optStr('Valeur estimée (Sceaux)'),
    }
    const event = validate(GameEvent, candidate, row, issues)
    if (event === null) continue
    events.push(event)
    frenchNames.set(event.id, row.str('Nom (FR)'))
  }
  checkUnique(events, (e) => e.id, 'ID', sheet, issues)
  checkUnique(events, (e) => e.name, 'nom', sheet, issues)
  for (const e of events) {
    if (!e.choices.some((c) => c.effects.length === 0 || c.effects.every(isSafeEffect))) {
      issues.add('warning', sheet, e.id, 'aucun choix sûr (Légende : un choix sûr existe toujours)')
    }
  }
  if (events.length > 0) {
    issues.add(
      'note',
      sheet,
      undefined,
      'situations et libellés des choix en français seulement : la version anglaise les reprend tels quels',
    )
  }
  return { events, frenchNames }
}

/** Effet sans risque ni perte de bâtiment ou de vie (Sceaux et bonus acceptés). */
function isSafeEffect(e: { type: string }): boolean {
  return !['lives', 'loseBuilding', 'chance', 'elite'].includes(e.type)
}

/** Textes d'origine d'un contenu, tels que les onglets de contenu les donnent. */
interface SourceText {
  id: string
  /** Nom en anglais. */
  name: string
  /** Effet en français. */
  effect: string
  /** Production en français (bâtiments). */
  production: string | null
}

/**
 * Onglet « Traductions » : nom français, effet et production anglais. Les colonnes
 * « Nom (EN) », « Effet (FR) » et « Production (FR) » recopient le texte d'origine ;
 * s'il a changé depuis, la traduction est signalée à revoir. Une traduction
 * absente retombe sur le texte d'origine (avertissement).
 */
function compileTexts(
  workbook: Workbook,
  sources: readonly SourceText[],
  issues: Issues,
): Record<string, ContentText> {
  const sheet = SHEETS.translations
  const byId = new Map<string, Row>()
  if (workbook[sheet] === undefined) {
    issues.add(
      'warning',
      sheet,
      undefined,
      'onglet absent : textes laissés dans leur langue d’origine',
    )
  } else {
    const rows = readSheet(
      workbook,
      sheet,
      [
        'ID',
        'Nom (EN)',
        'Nom (FR)',
        'Effet (FR)',
        'Effet (EN)',
        'Production (FR)',
        'Production (EN)',
      ],
      issues,
    )
    for (const row of rows) {
      const id = row.str('ID')
      if (byId.has(id)) issues.add('error', sheet, id, 'ID en double')
      byId.set(id, row)
    }
  }
  const known = new Set(sources.map((s) => s.id))
  for (const id of byId.keys()) {
    if (!known.has(id)) issues.add('warning', sheet, id, 'ID inconnu dans les onglets de contenu')
  }

  const missing: string[] = []
  const texts: Record<string, ContentText> = {}
  for (const source of sources) {
    const row = byId.get(source.id)
    if (row === undefined) {
      missing.push(source.id)
    } else {
      const stale = (column: string, current: string | null) => {
        if ((row.optStr(column) ?? null) !== current) {
          issues.add(
            'warning',
            sheet,
            source.id,
            `« ${column} » ne correspond plus à l'onglet d'origine : traduction à revoir`,
          )
        }
      }
      stale('Nom (EN)', source.name)
      stale('Effet (FR)', source.effect)
      stale('Production (FR)', source.production)
    }
    const translated = (column: string): string | null => row?.optStr(column) ?? null
    const pick = (column: string, fallback: string) => {
      const value = translated(column)
      if (value === null && row !== undefined) {
        issues.add('warning', sheet, source.id, `« ${column} » vide : texte d'origine conservé`)
      }
      return value ?? fallback
    }
    const text: ContentText = {
      name: { en: source.name, fr: pick('Nom (FR)', source.name) },
      effect: { fr: source.effect, en: pick('Effet (EN)', source.effect) },
    }
    if (source.production !== null) {
      text.production = { fr: source.production, en: pick('Production (EN)', source.production) }
    }
    texts[source.id] = text
  }
  if (missing.length > 0 && workbook[sheet] !== undefined) {
    issues.add('warning', sheet, undefined, `pas de traduction pour ${missing.join(', ')}`)
  }
  checkForeignNames(texts, issues)
  return texts
}

/**
 * Un texte français qui cite un contenu par son nom anglais (ou l'inverse) reste
 * dans l'autre langue à l'écran : on le signale.
 */
function checkForeignNames(texts: Record<string, ContentText>, issues: Issues) {
  const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const names = Object.values(texts)
    .map((t) => t.name)
    .filter((n) => n.en !== n.fr)
  const pattern = (name: string) => new RegExp(`(?<!\\p{L})${escapeRegex(name)}s?(?!\\p{L})`, 'u')
  const enNames = names.map((n) => ({ name: n.en, re: pattern(n.en) }))
  const frNames = names.map((n) => ({ name: n.fr, re: pattern(n.fr) }))
  for (const [id, text] of Object.entries(texts)) {
    const check = (locale: string, value: string | undefined, foreign: typeof enNames) => {
      if (value === undefined) return
      for (const { name, re } of foreign) {
        if (re.test(value)) {
          issues.add(
            'warning',
            SHEETS.translations,
            id,
            `texte ${locale} qui cite « ${name} » dans l'autre langue`,
          )
        }
      }
    }
    for (const field of [text.effect, text.production]) {
      check('français', field?.fr, enNames)
      check('anglais', field?.en, frNames)
    }
  }
}

/* ------------------------------------------------------------------------ */
/* Contrôles de cohérence (avertissements : le build passe, on les signale) */
/* ------------------------------------------------------------------------ */

/** Libellé du tableur correspondant à un identifiant de code, pour les messages. */
function sheetLabel(table: Readonly<Record<string, string>>, value: string): string {
  return Object.keys(table).find((k) => table[k] === value) ?? String(value)
}

function checkBuildings(
  buildings: readonly Building[],
  priceRanges: Partial<Record<Rarity, readonly [number, number]>>,
  issues: Issues,
) {
  const sheet = SHEETS.buildings
  const warn = (b: Building, message: string) => issues.add('warning', sheet, b.id, message)
  const label = (b: Building) => `${b.name}`

  for (const b of buildings) {
    const range = priceRanges[b.rarity]
    if (range !== undefined && (b.price < range[0] || b.price > range[1])) {
      warn(
        b,
        `${label(b)} : prix ${b.price} hors de la fourchette ${sheetLabel(rarityFromSheet, b.rarity)} (${range[0]}–${range[1]})`,
      )
    }
    if (b.trigger === 'active' && b.cooldown === null) {
      warn(b, `${label(b)} : déclenchement Actif sans cooldown`)
    }
    if (b.trigger !== 'active' && b.cooldown !== null) {
      warn(b, `${label(b)} : cooldown renseigné alors que le déclenchement n'est pas Actif`)
    }
    if (b.trigger !== 'active' && (b.costs.length > 0 || b.damageMin !== null)) {
      warn(b, `${label(b)} : coût ou dégâts renseignés sur un bâtiment non Actif`)
    }
    if (b.damageMin !== null && b.accuracy === null) {
      warn(b, `${label(b)} : dégâts sans précision`)
    }
    if (
      b.trigger === 'active' &&
      b.damageMin !== null &&
      b.costs.length === 0 &&
      !/ne mange pas/i.test(b.effectText)
    ) {
      warn(b, `${label(b)} : attaque sans aucun coût en ressource`)
    }
    if (b.trigger === 'production' && b.productionText === null) {
      warn(b, `${label(b)} : déclenchement Production sans valeur de production`)
    }
    if (b.trigger !== 'production' && b.production.length > 0) {
      warn(
        b,
        `${label(b)} : production fixe (${b.productionText}) sur un bâtiment ${sheetLabel(triggerFromSheet, b.trigger)}, absente du texte d'effet`,
      )
    }
    if (b.productionText !== null && b.production.length === 0) {
      issues.add(
        'note',
        sheet,
        b.id,
        `${label(b)} : production « ${b.productionText} » non fixe, laissée à la bibliothèque d'effets`,
      )
    }
    const expectedUnlock =
      b.faction === 'neutral'
        ? b.rarity === 'common' || b.rarity === 'rare'
          ? 'start'
          : 'renown'
        : b.faction === 'crown'
          ? b.rarity === 'common'
            ? 'start'
            : 'renown'
          : 'kingdom'
    if (b.unlock !== expectedUnlock) {
      warn(
        b,
        `${label(b)} : déblocage « ${sheetLabel(unlockFromSheet, b.unlock)} », alors que la règle du GDD §5 donne « ${sheetLabel(unlockFromSheet, expectedUnlock)} »`,
      )
    }
  }
}

/** Compare la colonne « Évolution » des bâtiments à l'onglet Évolutions. */
function checkEvolutionLinks(
  buildings: readonly Building[],
  evolutionColumn: ReadonlyMap<string, string | null>,
  evolutions: readonly Evolution[],
  issues: Issues,
) {
  const byId = new Map(buildings.map((b) => [b.id, b]))
  const byName = new Map(buildings.map((b) => [b.name, b]))

  for (const e of evolutions) {
    const homonym = byName.get(e.name)
    if (homonym !== undefined) {
      issues.add(
        'warning',
        SHEETS.evolutions,
        e.id,
        `le résultat « ${e.name} » porte le même nom que le bâtiment ${homonym.id}, avec un effet différent`,
      )
    }
  }

  for (const b of buildings) {
    const listed = new Map<string, string | null>()
    const cell = evolutionColumn.get(b.id)
    if (cell != null) {
      for (const item of cell.split('·').map((s) => s.trim())) {
        const match = /^(.+?)(?:\s*\(\+\s*(.+?)\))?$/.exec(item)
        if (match !== null) listed.set((match[1] as string).trim(), match[2]?.trim() ?? null)
      }
    }
    const actual = evolutions.filter((e) => e.ingredients.includes(b.id))
    const withoutPartner: string[] = []
    for (const e of actual) {
      const partnerId = e.ingredients.find((id) => id !== b.id)
      const partner = partnerId === undefined ? undefined : byId.get(partnerId)
      if (!listed.has(e.name)) {
        issues.add(
          'warning',
          SHEETS.buildings,
          b.id,
          `${b.name} : la colonne Évolution ne mentionne pas ${e.name} (${e.id}, avec ${partner?.name})`,
        )
      } else if (listed.get(e.name) === null) {
        withoutPartner.push(e.name)
      } else if (listed.get(e.name) !== partner?.name) {
        issues.add(
          'warning',
          SHEETS.buildings,
          b.id,
          `${b.name} : la colonne Évolution donne ${e.name} avec ${listed.get(e.name)}, l'onglet Évolutions avec ${partner?.name}`,
        )
      }
    }
    if (withoutPartner.length > 0) {
      issues.add(
        'note',
        SHEETS.buildings,
        b.id,
        `${b.name} : colonne Évolution sans partenaire pour ${withoutPartner.join(', ')} (ailleurs : « Résultat (+ Partenaire) »)`,
      )
    }
    for (const resultName of listed.keys()) {
      if (!actual.some((e) => e.name === resultName)) {
        issues.add(
          'warning',
          SHEETS.buildings,
          b.id,
          `${b.name} : la colonne Évolution mentionne ${resultName}, absent de l'onglet Évolutions pour ce bâtiment`,
        )
      }
    }
  }
}

export function compileWorkbook(workbook: Workbook): CompileResult {
  const issues = new Issues()
  const priceRanges = readPriceRanges(workbook, issues)
  const { buildings, evolutionColumn } = compileBuildings(workbook, issues)
  const decor = compileDecor(workbook, issues)
  const plots = compilePlots(workbook, issues)
  const relics = compileRelics(workbook, issues)
  const modifiers = compileModifiers(workbook, issues)
  const evolutions = compileEvolutions(workbook, buildings, issues)
  const { events, frenchNames } = compileEvents(workbook, buildings, issues)

  checkBuildings(buildings, priceRanges, issues)
  checkEvolutionLinks(buildings, evolutionColumn, evolutions, issues)

  const sources: SourceText[] = [
    ...[...buildings, ...evolutions].map((b) => ({
      id: b.id,
      name: b.name,
      effect: b.effectText,
      production: b.productionText,
    })),
    ...[...decor, ...plots, ...relics, ...modifiers].map((c) => ({
      id: c.id,
      name: c.name,
      effect: c.effectText,
      production: null,
    })),
  ]
  const texts = compileTexts(workbook, sources, issues)
  // Événements : nom français dans leur propre onglet ; la situation sert de texte d'effet.
  for (const e of events) {
    texts[e.id] = {
      name: { en: e.name, fr: frenchNames.get(e.id) ?? e.name },
      effect: { fr: e.situation, en: e.situation },
    }
  }

  return {
    data: issues.hasErrors
      ? null
      : { buildings, decor, plots, relics, modifiers, evolutions, events, texts },
    issues: issues.list,
  }
}
