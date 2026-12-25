/**
 * Compare les styles de règles du laboratoire avec des joueurs automatiques.
 *
 *   pnpm --filter @kingsplot/balance lab:measure -- [--runs 200]
 *
 * Trois joueurs : « réfléchi » (achats simples, choix du style réfléchis), « choix au hasard »
 * (mêmes achats, choix du style tirés au sort) et « tout au hasard ». L'écart entre eux dit si les
 * décisions comptent. Ces chiffres ne disent pas si un style est amusant : il faut y jouer.
 */
import {
  buy,
  type CombatOrder,
  type CombatResult,
  canPlace,
  type Destination,
  deriveSeed,
  move,
  PLAYABLE_FACTIONS,
  type PlayableFaction,
  Rng,
  type RunState,
  sell,
} from '@kingsplot/engine'
import { addBuildings, bestSpot, offerScore, plotSpot, shopPhase } from '../runs.js'
import {
  battle,
  camp,
  cashOut,
  chooseFoe,
  ctx,
  foeAt,
  hasRecipes,
  type LabState,
  MODES,
  type ModeId,
  nextCard,
  nextRound,
  order,
  scout,
  settle,
  start,
  TUNING,
  takeRelic,
} from './modes.js'
import { evolved, pairs, RECIPES } from './recipes.js'

addBuildings(evolved)

const i = process.argv.indexOf('--runs')
const RUNS = i > 0 ? Number(process.argv[i + 1]) : 200
type Player = 'smart' | 'randomChoice' | 'random'
const NO_SNAPSHOT = 0
const REPAIR_UNDER = Number(process.env.RU ?? 0.7)

/** Où poser une offre : fusion, plateau, sinon rien. */
function destination(run: RunState, index: number): Destination | null {
  const o = run.shop[index]
  if (!o || o.sold) return null
  if (o.kind === 'plot') {
    const at = plotSpot(run, o.id)
    return at && { to: 'board', ...at }
  }
  const twin = run.buildings.find((b) => b.buildingId === o.id && b.level === 1)
  if (twin) return { to: 'merge', targetUid: twin.uid }
  const at = bestSpot(run, o.id)
  return at && { to: 'board', ...at }
}

function randomShop(state: RunState, rng: Rng): RunState {
  let s = state
  for (let tries = 0; tries < 12; tries++) {
    const index = rng.int(0, s.shop.length - 1)
    const o = s.shop[index]
    if (!o || o.sold || o.price > s.seals) continue
    const to = destination(s, index)
    const r = to && buy(s, ctx, index, to)
    if (r?.ok) s = r.state
  }
  return s
}

function cards(state: LabState, random: boolean, rng: Rng): LabState {
  let s = state
  while (s.picked < TUNING.cartes.picks) {
    const run = s.run
    const options = run.shop
      .map((o, n) => ({ n, o, to: destination(run, n) }))
      .filter((x) => x.to)
      .map((x) => ({
        ...x,
        score: random ? rng.next() : x.o.kind === 'plot' ? 14 : offerScore(run, x.o.id),
      }))
      .sort((a, b) => b.score - a.score)
    const best = options[0]
    if (best?.to) {
      const r = buy(run, ctx, best.n, best.to)
      s = nextCard(s, r.ok ? r.state : run)
      continue
    }
    // Plus de place : on démolit le moins bon bâtiment, puis on reprend la pioche.
    const worst = [...run.buildings].sort(
      (a, b) => offerScore(run, a.buildingId) * a.level - offerScore(run, b.buildingId) * b.level,
    )[0]
    const sold = worst && sell(run, ctx, worst.uid)
    if (!sold?.ok) return nextCard(s, run)
    s = { ...s, run: { ...sold.state, seals: 0 } }
  }
  return s
}

const chanceToWin = (s: LabState, n: number, foe?: LabState['foes'][number]) => {
  let wins = 0
  for (let k = 0; k < n; k++) {
    if (battle(s, [], 1000 + k, foe, NO_SNAPSHOT).winner === 'A') wins++
  }
  return wins / n
}

/** Ordres du joueur réfléchi : ravitaillement tôt, assaut une fois lancé, remparts sous 50 % de PV. */
function smartOrders(s: LabState): CombatOrder[] {
  const round = s.run.round
  const list = [order('ravitaillement', 20, round), order('assaut', 60, round)]
  const seen = battle(s, list, 0, undefined, 10)
  const low = seen.events.find(
    (e) => e.type === 'snapshot' && e.kingdoms.A.hp < e.kingdoms.A.maxHp / 2,
  )
  return low ? [...list, order('remparts', low.tick + 5, round)] : list
}

/**
 * Rapproche les ingrédients : achète celui qui complète une recette et le pose au contact de
 * l'autre, puis déplace ceux qui sont déjà là. Renvoie la run inchangée si rien ne s'y prête.
 */
function seekRecipes(run: RunState): RunState {
  let s = run
  const spots = (id: string, uid?: string) => {
    const out: Destination[] = []
    for (let y = 0; y < 6; y++)
      for (let x = 0; x < 9; x++)
        for (const rotation of [0, 1] as const)
          if (!canPlace(s, ctx, id, { x, y }, rotation, uid))
            out.push({ to: 'board', origin: { x, y }, rotation })
    return out
  }
  const ready = (r: RunState) => pairs(r, ctx).filter((p) => p.spot).length
  for (const { parts } of RECIPES) {
    for (const [have, want] of [parts, [...parts].reverse()]) {
      if (!have || !want || !s.buildings.some((b) => b.buildingId === have)) continue
      const index = s.shop.findIndex((o) => o.id === want && !o.sold && o.price <= s.seals)
      const owned = s.buildings.find((b) => b.buildingId === want)
      if (index < 0 && !owned) continue
      for (const to of spots(want, owned?.uid)) {
        const r = owned ? move(s, ctx, owned.uid, to) : buy(s, ctx, index, to)
        if (r.ok && ready(r.state) > ready(s)) {
          s = r.state
          break
        }
      }
    }
  }
  return s
}

interface Tally {
  runs: number
  success: number
  score: number
  rounds: number
  fights: number
  tight: number
  swings: number
  failed: number
  nearMiss: number
  made: number
}

/** L'avantage (part de PV) a-t-il changé de camp après les 5 premières secondes ? */
function swing(c: CombatResult): boolean {
  let lead = 0
  for (const e of c.events) {
    if (e.type !== 'snapshot' || e.tick < 50) continue
    const d = e.kingdoms.A.hp / e.kingdoms.A.maxHp - e.kingdoms.B.hp / e.kingdoms.B.maxHp
    if (Math.abs(d) < 0.05) continue
    if (lead !== 0 && Math.sign(d) !== lead) return true
    lead = Math.sign(d)
  }
  return false
}

function play(mode: ModeId, faction: PlayableFaction, seed: number, player: Player, t: Tally) {
  const rng = new Rng(deriveSeed(seed, 'player'))
  const dice = player !== 'smart'
  let s = start(mode, faction, seed)
  while (s.phase !== 'over') {
    if (s.phase === 'shop') t.made += s.made.length
    if (s.phase === 'path') {
      let pick = rng.int(0, 2)
      if (!dice) {
        // On vise le meilleur gain moyen, en jugeant avec le royaume d'avant la boutique.
        const left = TUNING.route.steps - s.run.round + 1
        const need = (TUNING.route.goal - s.points) / left
        const values = TUNING.route.foes.map((f, n) => {
          const p = chanceToWin(s, 5, s.foes[n])
          return p * Math.min(f.points, need * 1.6) - (1 - p) * (s.run.lives === 1 ? 2 : 0.6)
        })
        pick = values.indexOf(Math.max(...values))
      }
      s = chooseFoe(s, pick)
    } else if (s.phase === 'shop') {
      if (mode === 'cartes') s = cards(s, player === 'random', rng)
      else if (player === 'random') s = { ...s, run: randomShop(s.run, rng) }
      else {
        const seek = (r: RunState) => (hasRecipes(mode) && !dice ? seekRecipes(r) : r)
        const bought = shopPhase(seek(s.run), { name: '', opponents: 'pool' })
        const plan = { ...s, run: seek(bought) }
        // La route : deux éclaireurs pour comparer deux plans d'achat.
        const other = { ...s, run: randomShop(s.run, rng) }
        const seen = dice ? null : scout(plan)
        const alt = seen && scout({ ...other, scouts: seen.state.scouts })
        s = seen && alt && alt.chance > seen.chance ? other : plan
      }
      let orders: CombatOrder[] = []
      if (mode === 'ordres') {
        orders = dice
          ? (['assaut', 'remparts', 'ravitaillement'] as const).map((id) =>
              order(id, rng.int(10, 400), s.run.round),
            )
          : smartOrders(s)
      }
      const c = battle(s, orders, 0, undefined, 10)
      const winner = c.winner === 'B' ? c.final.B : c.final.A
      t.fights++
      if (c.winner !== 'draw' && winner.hp / winner.maxHp <= 0.25) t.tight++
      if (swing(c)) t.swings++
      s = settle(s, c)
    } else if (s.phase === 'relic') {
      s = takeRelic(s, s.run.relicChoices[0] ?? null)
    } else if (mode === 'pari' && s.pot > 0) {
      const steps = TUNING.pari.pot
      const gain = (steps[s.run.wins + 1] ?? 0) - (steps[s.run.wins] ?? 0)
      let go = rng.chance(0.75)
      if (!dice) {
        let p = 0
        for (let k = 0; k < 8; k++) {
          p += chanceToWin(s, 1, foeAt(s.run, s.run.round + 1, false, 50 + k)) / 8
        }
        go = p * gain > (1 - p) * (s.run.lives === 1 ? s.pot : s.pot / 2)
      }
      s = go ? nextRound(s) : cashOut(s)
    } else if (mode === 'bastion') {
      const pick = (['repair', 'relic', 'seals'] as const)[rng.int(0, 2)] ?? 'repair'
      s = camp(s, dice ? pick : s.hp < REPAIR_UNDER ? 'repair' : 'relic')
    } else s = nextRound(s)
  }
  const { success, score } = s.result ?? { success: false, score: 0 }
  t.runs++
  t.score += score
  t.rounds += s.run.round
  if (success) t.success++
  else {
    t.failed++
    const goal =
      mode === 'route'
        ? TUNING.route.goal
        : mode === 'temoin' || mode === 'recettes' || mode === 'bastion'
          ? 10
          : TUNING.ordres.goal
    if (score >= goal * 0.7) t.nearMiss++
  }
}

const pct = (a: number, b: number) => `${Math.round((100 * a) / Math.max(1, b))} %`
const PLAYERS: [Player, string][] = [
  ['smart', 'réfléchi'],
  ['randomChoice', 'choix au hasard'],
  ['random', 'tout au hasard'],
]
console.log(
  '| Style | Joueur | Réussites | Score moyen | Manches | Combats serrés | Renversements | Échecs de justesse | Recettes par partie |',
)
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
const only = process.argv.indexOf('--only')
for (const m of MODES.filter((x) => only < 0 || process.argv[only + 1]?.includes(x.id))) {
  for (const [player, label] of PLAYERS) {
    // Ces deux styles n'ont pas de choix à eux : les deux premiers joueurs sont les mêmes.
    if (player === 'randomChoice' && (m.id === 'temoin' || m.id === 'cartes')) continue
    const t: Tally = {
      runs: 0,
      success: 0,
      score: 0,
      rounds: 0,
      fights: 0,
      tight: 0,
      swings: 0,
      failed: 0,
      nearMiss: 0,
      made: 0,
    }
    for (let n = 0; n < RUNS; n++) {
      play(m.id, PLAYABLE_FACTIONS[n % 4] ?? 'crown', 70_000 + n, player, t)
    }
    const endless = m.id === 'pari'
    console.log(
      `| ${m.name} | ${label} | ${pct(t.success, t.runs)} | ${(t.score / t.runs).toFixed(1)} | ${(t.rounds / t.runs).toFixed(1)} | ${pct(t.tight, t.fights)} | ${pct(t.swings, t.fights)} | ${endless ? '—' : pct(t.nearMiss, t.failed)} | ${hasRecipes(m.id) ? (t.made / t.runs).toFixed(1) : '—'} |`,
    )
  }
}
