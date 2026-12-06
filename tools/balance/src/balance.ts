/**
 * Simulations d'équilibrage : valeur marginale de chaque bâtiment.
 *
 *   pnpm balance -- [--round 6] [--boards 40] [--fights 12] [--only B12,B14]
 *
 * Méthode : on génère des royaumes adverses aléatoires (même générateur que l'IA) pour une
 * manche donnée. Pour chaque bâtiment X et chaque royaume A de la faction de X (ou de toute
 * faction si X est neutre), on cherche un bon emplacement libre pour X (meilleur de K essais,
 * jugé sur quelques combats), puis on mesure sur d'autres combats le taux de victoire de A + X
 * contre le même panel d'adversaires que A seul. Le gain (en points de victoire) est rapporté à
 * la case et au prix en Sceaux. Les combats utilisent les mêmes graines avec et sans X.
 */
import { buildings } from '@kingsplot/data'
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  Board,
  generateOpponent,
  type Placement,
  type Rotation,
  RUN_RULES,
  type RunCatalog,
  shapeCells,
  simulateCombat,
} from '@kingsplot/engine'

const arg = (name: string, def: number) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? Number(process.argv[i + 1]) : def
}
const onlyArg = (() => {
  const i = process.argv.indexOf('--only')
  return i > 0 ? new Set(process.argv[i + 1]?.split(',')) : null
})()
const ROUND = arg('round', 6)
const BOARDS = arg('boards', 40)
const FIGHTS = arg('fights', 12)
const TRIES = arg('tries', 8)
const PROBE = 4

const byId = new Map(buildings.map((b) => [b.id, b]))
const defs = (id: string) => {
  const d = byId.get(id)
  if (!d) throw new Error(id)
  return d
}
const shapeOf = (id: string) => defs(id).shape
const catalog = { buildings, plots: [], relics: [] } as unknown as RunCatalog

// Royaumes de base et panel d'adversaires (deux familles de graines distinctes).
const bases = Array.from({ length: BOARDS }, (_, i) =>
  generateOpponent(catalog, RUN_RULES, 1000 + i, ROUND, false),
)
const panel = Array.from({ length: FIGHTS }, (_, i) =>
  generateOpponent(catalog, RUN_RULES, 90000 + i, ROUND, false),
)
const probePanel = Array.from({ length: PROBE }, (_, i) =>
  generateOpponent(catalog, RUN_RULES, 70000 + i, ROUND, false),
)

function score(
  a: readonly Placement[],
  foes: readonly { placements: Placement[] }[],
  salt: number,
) {
  let s = 0
  foes.forEach((f, i) => {
    const r = simulateCombat({
      seed: salt * 7919 + i,
      a: { placements: a },
      b: { placements: f.placements },
      defs,
    })
    s += r.winner === 'A' ? 1 : r.winner === 'draw' ? 0.5 : 0
  })
  return s / foes.length
}

let rngState = 12345
const rnd = (n: number) => {
  rngState = (rngState * 1103515245 + 12345) % 2147483648
  return rngState % n
}

function candidates(base: readonly Placement[], id: string, n: number): Placement[][] {
  const out: Placement[][] = []
  for (let t = 0; t < 400 && out.length < n; t++) {
    const p: Placement = {
      uid: '__X__',
      buildingId: id,
      origin: { x: rnd(BOARD_WIDTH), y: rnd(BOARD_HEIGHT) },
      rotation: rnd(4) as Rotation,
    }
    const next = [...base, p]
    if (Board.validate(next, shapeOf).length === 0) out.push(next)
  }
  return out
}

const rows: string[] = []
const ids = buildings.filter((b) => !onlyArg || onlyArg.has(b.id))
const baseScore = bases.map((b, i) => score(b.placements, panel, i))
for (const b of ids) {
  let gain = 0
  let n = 0
  bases.forEach((base, i) => {
    if (b.faction !== 'neutral' && base.faction !== b.faction) return
    const cands = candidates(base.placements, b.id, TRIES)
    if (cands.length === 0) return
    let best = cands[0] as Placement[]
    let bestS = -1
    for (const c of cands) {
      const s = score(c, probePanel, 500 + i)
      if (s > bestS) {
        bestS = s
        best = c
      }
    }
    gain += score(best, panel, i) - (baseScore[i] ?? 0)
    n++
  })
  const cells = shapeCells(b.shape).length
  const g = n ? (100 * gain) / n : Number.NaN
  rows.push(
    [
      b.id,
      b.name,
      b.faction,
      b.rarity,
      b.price,
      cells,
      n,
      g.toFixed(1),
      (g / cells).toFixed(1),
      (g / b.price).toFixed(1),
    ].join('\t'),
  )
  process.stderr.write(`${b.id} ${g.toFixed(1)}\n`)
}
const byFaction = new Map<string, number[]>()
bases.forEach((b, i) => {
  byFaction.set(b.faction, [...(byFaction.get(b.faction) ?? []), baseScore[i] ?? 0])
})
for (const [f, v] of byFaction) {
  process.stderr.write(
    `faction ${f} : ${((100 * v.reduce((x, y) => x + y, 0)) / v.length).toFixed(1)} % de victoires (${v.length} royaumes)\n`,
  )
}
console.log(
  ['id', 'name', 'faction', 'rarity', 'price', 'cells', 'n', 'gain', 'perCell', 'perSeal'].join(
    '\t',
  ),
)
console.log(rows.join('\n'))
