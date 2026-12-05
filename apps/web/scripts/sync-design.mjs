// Copie les jetons et le sprite d'icônes provisoires du design (design/ui) dans le client.
// design/ui reste la source de vérité ; un test vérifie que les copies sont à jour.
//
//   pnpm --filter @kingsplot/web design:sync
import { copyFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '../../..')
const web = path.resolve(import.meta.dirname, '..')

export const DESIGN_COPIES = [
  ['design/ui/tokens.css', 'src/styles/tokens.css'],
  ['design/ui/tokens.json', 'src/styles/tokens.json'],
  ['design/ui/icons/placeholders.svg', 'public/icons/placeholders.svg'],
  ['design/ui/icons/ui.svg', 'public/icons/ui.svg'],
]

for (const [from, to] of DESIGN_COPIES) {
  mkdirSync(path.dirname(path.join(web, to)), { recursive: true })
  copyFileSync(path.join(root, from), path.join(web, to))
  console.log(`${from} → apps/web/${to}`)
}
