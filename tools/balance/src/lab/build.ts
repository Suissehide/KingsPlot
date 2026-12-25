/** Fabrique la page jouable du laboratoire : `pnpm --filter @kingsplot/balance lab`. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))
const out = await build({
  entryPoints: [here('./play.ts')],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minifySyntax: true,
  charset: 'utf8',
  write: false,
})
const code = (out.outputFiles[0]?.text ?? '').replaceAll('</script', '<\\/script')
const page = readFileSync(here('./play.html'), 'utf8').replace('/*CODE*/', () => code)
mkdirSync(here('../../dist'), { recursive: true })
writeFileSync(here('../../dist/lab.html'), page)
console.log(`tools/balance/dist/lab.html : ${Math.round(page.length / 1024)} Ko`)
