/**
 * Génère la réserve d'adversaires prêts (G-17) : `packages/data/src/generated/opponents.json`.
 *
 *   pnpm --filter @kingsplot/balance opponents [--runs 300] [--keep 12]
 *
 * Deux passes de runs du joueur automatique, avec les règles du jeu : la première contre le
 * générateur au hasard, la seconde contre les royaumes de la première. On enregistre chaque
 * royaume après la boutique (manche, faction), on mesure sa force contre ceux de sa manche, puis
 * on en garde au plus `keep` par manche et par faction, étalés du plus faible au plus fort. À relancer après tout changement
 * d'équilibrage qui touche les bâtiments ou les règles de run.
 *
 * Le kit de départ (G-16 : Village Square 3×3 avec Ferme et Lumber Camp) est réservé au joueur :
 * les adversaires sont enregistrés dans des runs qui partent de l'ancienne Village Square 3×2 vide.
 */
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { plots } from '@kingsplot/data'
import {
  chooseRelic,
  deriveSeed,
  fight,
  kingdomHp,
  type OpponentBoard,
  PLAYABLE_FACTIONS,
  pickOpponent,
  Rng,
  RUN_RULES,
  simulateCombat,
} from '@kingsplot/engine'
import { type Config, catalog, ctx, def, setOpponentPool, shopPhase, startState } from './runs.js'

const argNum = (name: string, value: number) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? Number(process.argv[i + 1]) : value
}
const RUNS = argNum('runs', 200)
const KEEP = argNum('keep', 12)
const MAX_ROUND = 14
const plotShape = (id: string) => ctx.catalog.plots.find((p) => p.id === id)?.shape
const out = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../packages/data/src/generated/opponents.json',
)

function collect(seedBase: number): OpponentBoard[] {
  const config: Config = { name: 'pool', opponents: 'pool' }
  const boards: OpponentBoard[] = []
  for (const faction of PLAYABLE_FACTIONS) {
    for (let i = 0; i < RUNS; i++) {
      let s = startState(seedBase + i, faction, config)
      while (s.phase !== 'over') {
        if (s.phase === 'reward') {
          const r = chooseRelic(s, ctx, s.relicChoices[0] ?? null)
          if (!r.ok) break
          s = r.state
          continue
        }
        s = shopPhase(s, config)
        const result = fight(s, ctx, def)
        if (s.round <= MAX_ROUND) {
          boards.push({
            round: s.round,
            faction,
            strong: false,
            placements: s.buildings.map(
              (b) =>
                [
                  b.buildingId,
                  b.origin.x,
                  b.origin.y,
                  b.rotation,
                  b.level,
                  ...(b.size ? [b.size] : []),
                ] as unknown as OpponentBoard['placements'][number],
            ),
            plots: s.plots
              .filter((p) => p.plotId !== 'P00')
              .map((p) => [p.plotId, p.origin.x, p.origin.y, p.rotation] as const),
          })
        }
        s = result.state
      }
    }
  }
  return boards
}

/** Force d'un royaume : part de victoires contre `DUELS` royaumes de la même manche. */
const DUELS = 60
const CANDIDATES = 80
/**
 * Part des royaumes gardée, du plus faible au plus fort. Les runs qui durent sont les plus
 * fortes : sans coupe, les dernières manches n'auraient que des adversaires d'exception.
 */
const top = (round: number) => Math.min(1, 1 - 0.05 * (round - 8))
function input(o: OpponentBoard) {
  const board = pickOpponent([o], 0, o.round, false, plotShape)
  if (!board) throw new Error('Royaume illisible')
  return { placements: board.placements, plots: board.plots ?? [] }
}

/**
 * KEEP royaumes par manche et faction, étalés du plus faible au plus fort : la difficulté d'une
 * manche ne dépend plus de quelques tirages. `strong` : deuxième quart le plus fort de la manche (élites).
 */
function sample(boards: readonly OpponentBoard[]): OpponentBoard[] {
  const rng = new Rng(deriveSeed(2026, 'opponents'))
  const kept: OpponentBoard[] = []
  for (let round = 1; round <= MAX_ROUND; round++) {
    const field = PLAYABLE_FACTIONS.flatMap((faction) => {
      const bucket = boards.filter((b) => b.round === round && b.faction === faction)
      while (bucket.length > CANDIDATES) bucket.splice(rng.int(0, bucket.length - 1), 1)
      return bucket
    }).map((board) => ({ board, kingdom: input(board), strength: 0 }))
    const rules = { baseHp: kingdomHp(RUN_RULES, round), snapshotEveryTicks: 0 }
    for (const me of field) {
      for (let i = 0; i < DUELS; i++) {
        const foe = field[rng.int(0, field.length - 1)]
        if (!foe) continue
        const { winner } = simulateCombat({
          seed: i,
          defs: def,
          rules,
          a: me.kingdom,
          b: foe.kingdom,
        })
        me.strength += winner === 'A' ? 1 : winner === 'draw' ? 0.5 : 0
      }
    }
    const picks = PLAYABLE_FACTIONS.flatMap((faction) => {
      const sorted = field
        .filter((x) => x.board.faction === faction)
        .sort((x, y) => x.strength - y.strength)
      if (sorted.length <= KEEP) return sorted
      return Array.from(
        { length: KEEP },
        (_, i) =>
          sorted[
            Math.floor(((i + 0.5) / KEEP) * top(round) * sorted.length)
          ] as (typeof sorted)[number],
      )
    })
    const ranked = [...picks].sort((x, y) => y.strength - x.strength)
    // Élites : au-dessus de la moyenne, sans les tout meilleurs.
    const strong = new Set(ranked.slice(Math.ceil(ranked.length / 4), Math.ceil(ranked.length / 2)))
    kept.push(...picks.map((x) => ({ ...x.board, strong: strong.has(x) })))
  }
  return kept
}

// Départ des adversaires : sans le kit du joueur (G-16), Village Square 3×2 vide.
ctx.rules = { ...RUN_RULES, startingBuildings: [] }
;(catalog as { plots: unknown }).plots = plots.map((p) =>
  p.id === 'P00' ? { ...p, shape: '3x2', cells: 6 } : p,
)
setOpponentPool([])
const first = sample(collect(100_000))
process.stderr.write(`passe 1 : ${first.length} royaumes\n`)
setOpponentPool(first)
const pool = sample(collect(200_000))
writeFileSync(out, `${JSON.stringify(pool)}\n`)
const counts = Array.from(
  { length: MAX_ROUND },
  (_, r) => pool.filter((b) => b.round === r + 1).length,
)
process.stderr.write(
  `passe 2 : ${pool.length} royaumes (par manche : ${counts.join(' ')}) → ${out}\n`,
)
