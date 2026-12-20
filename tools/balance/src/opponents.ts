/**
 * Génère la réserve d'adversaires prêts (G-17) : `packages/data/src/generated/opponents.json`.
 *
 *   pnpm --filter @kingsplot/balance opponents [--runs 300] [--keep 12]
 *
 * Deux passes de runs du joueur automatique, avec les règles du jeu : la première contre le
 * générateur au hasard, la seconde contre les royaumes de la première. On enregistre chaque
 * royaume après la boutique (manche, faction, victoire ou non), puis on en garde au plus `keep`
 * par manche et par faction, en mêlant gagnants et perdants. À relancer après tout changement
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
  type OpponentBoard,
  PLAYABLE_FACTIONS,
  Rng,
  RUN_RULES,
} from '@kingsplot/engine'
import { type Config, catalog, ctx, def, setOpponentPool, shopPhase, startState } from './runs.js'

const argNum = (name: string, value: number) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? Number(process.argv[i + 1]) : value
}
const RUNS = argNum('runs', 300)
const KEEP = argNum('keep', 12)
const MAX_ROUND = 14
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
            won: result.combat.winner === 'A',
            placements: s.buildings.map(
              (b) => [b.buildingId, b.origin.x, b.origin.y, b.rotation, b.level] as const,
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

/** Au plus KEEP royaumes par manche et faction, moitié gagnants si possible. */
function sample(boards: readonly OpponentBoard[]): OpponentBoard[] {
  const rng = new Rng(deriveSeed(2026, 'opponents'))
  const shuffle = <T>(list: T[]) => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = rng.int(0, i)
      ;[list[i], list[j]] = [list[j] as T, list[i] as T]
    }
    return list
  }
  const kept: OpponentBoard[] = []
  for (let round = 1; round <= MAX_ROUND; round++) {
    for (const faction of PLAYABLE_FACTIONS) {
      const bucket = boards.filter((b) => b.round === round && b.faction === faction)
      const winners = shuffle(bucket.filter((b) => b.won))
      const losers = shuffle(bucket.filter((b) => !b.won))
      const half = Math.ceil(KEEP / 2)
      const pick = [
        ...winners.slice(0, half),
        ...losers.slice(0, KEEP - Math.min(half, winners.length)),
      ]
      kept.push(...pick.slice(0, KEEP))
    }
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
