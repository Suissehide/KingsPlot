import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = path.resolve(__dirname, '../../../..')
const web = path.resolve(__dirname, '../..')

// Mêmes paires que scripts/sync-design.mjs
const COPIES = [
  ['design/ui/tokens.css', 'src/styles/tokens.css'],
  ['design/ui/tokens.json', 'src/styles/tokens.json'],
  ['design/ui/icons/placeholders.svg', 'public/icons/placeholders.svg'],
  ['design/ui/icons/ui.svg', 'public/icons/ui.svg'],
] as const

describe('copies du design dans le client', () => {
  it.each(COPIES)(
    '%s est à jour (sinon : pnpm --filter @kingsplot/web design:sync)',
    (from, to) => {
      const source = readFileSync(path.join(root, from), 'utf8')
      const copy = readFileSync(path.join(web, to), 'utf8')
      expect(copy).toBe(source)
    },
  )
})
