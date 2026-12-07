/**
 * pnpm data:build  : compile design/KingsPlot-Reference.xlsx vers src/generated/*.json
 *                    et écrit le rapport d'incohérences DATA_REPORT.md.
 * pnpm data:check  : même compilation sans écrire ; échoue si les fichiers commités
 *                    ne sont pas à jour (utilisé par la CI).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as XLSX from 'xlsx'
import { type Cell, compileWorkbook, type Issue, type Workbook } from '../src/compile.js'
import type { GameData } from '../src/schemas.js'

const packageDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const repoDir = join(packageDir, '..', '..')
const workbookPath = join(repoDir, 'design', 'KingsPlot-Reference.xlsx')
const generatedDir = join(packageDir, 'src', 'generated')
const reportPath = join(packageDir, 'DATA_REPORT.md')
const checkOnly = process.argv.includes('--check')

const fileNames: Record<keyof GameData, string> = {
  buildings: 'buildings.json',
  decor: 'decor.json',
  plots: 'plots.json',
  relics: 'relics.json',
  modifiers: 'modifiers.json',
  evolutions: 'evolutions.json',
  events: 'events.json',
  texts: 'texts.json',
}

function readWorkbook(path: string): Workbook {
  const book = XLSX.read(readFileSync(path), { type: 'buffer' })
  const sheets: Record<string, Cell[][]> = {}
  for (const name of book.SheetNames) {
    const sheet = book.Sheets[name]
    if (sheet === undefined) continue
    sheets[name] = XLSX.utils.sheet_to_json<Cell[]>(sheet, {
      header: 1,
      raw: true,
      defval: null,
      blankrows: false,
    })
  }
  return sheets
}

const LEVEL_TITLES: Record<Issue['level'], string> = {
  error: 'Erreurs (bloquantes)',
  warning: 'Incohérences à arbitrer',
  note: 'Remarques',
}

function renderReport(issues: readonly Issue[], data: GameData | null): string {
  const lines = [
    '# Rapport de compilation des données',
    '',
    '> Fichier généré par `pnpm data:build` à partir de `design/KingsPlot-Reference.xlsx`. Ne pas modifier à la main.',
    '',
  ]
  if (data !== null) {
    lines.push(
      `Contenu : ${data.buildings.length} bâtiments, ${data.decor.length} aménagements, ` +
        `${data.plots.length} parcelles, ${data.relics.length} reliques, ` +
        `${data.modifiers.length} modificateurs, ${data.evolutions.length} évolutions, ` +
        `${data.events.length} événements, ` +
        `${Object.keys(data.texts).length} textes traduits (FR/EN).`,
      '',
    )
  }
  for (const level of ['error', 'warning', 'note'] as const) {
    const ofLevel = issues.filter((i) => i.level === level)
    if (ofLevel.length === 0) continue
    lines.push(`## ${LEVEL_TITLES[level]} (${ofLevel.length})`, '')
    for (const issue of ofLevel) {
      const where = issue.ref === undefined ? issue.sheet : `${issue.sheet} ${issue.ref}`
      lines.push(`- **${where}** : ${issue.message}`)
    }
    lines.push('')
  }
  if (issues.length === 0) lines.push('Aucune incohérence détectée.', '')
  return lines.join('\n')
}

const toJson = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`

const { data, issues } = compileWorkbook(readWorkbook(workbookPath))
const outputs = new Map<string, string>([[reportPath, renderReport(issues, data)]])
if (data !== null) {
  for (const [key, fileName] of Object.entries(fileNames) as [keyof GameData, string][]) {
    outputs.set(join(generatedDir, fileName), toJson(data[key]))
  }
}

const count = (level: Issue['level']) => issues.filter((i) => i.level === level).length
for (const issue of issues.filter((i) => i.level === 'error')) {
  console.error(`✗ ${issue.sheet}${issue.ref ? ` ${issue.ref}` : ''} : ${issue.message}`)
}
console.log(
  `${count('error')} erreur(s), ${count('warning')} incohérence(s), ${count('note')} remarque(s) — détail dans ${relative(repoDir, reportPath)}`,
)

if (checkOnly) {
  const stale = [...outputs].filter(([path, content]) => {
    try {
      return readFileSync(path, 'utf8') !== content
    } catch {
      return true
    }
  })
  for (const [path] of stale) console.error(`✗ pas à jour : ${relative(repoDir, path)}`)
  if (stale.length > 0) console.error('Lancer `pnpm data:build` et committer le résultat.')
  process.exitCode = data === null || stale.length > 0 ? 1 : 0
} else {
  for (const [path, content] of outputs) writeFileSync(path, content)
  process.exitCode = data === null ? 1 : 0
}
