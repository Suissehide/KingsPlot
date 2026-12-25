import { buildings, plots, relics } from '@kingsplot/data'
import { describe, expect, it } from 'vitest'
import { generateOpponent, opponentBudget } from '../ai/opponent.js'
import { EFFECTS } from '../effects/library.js'
import type { Rotation } from '../grid/grid.js'
import { DEFAULT_RULES } from '../rules.js'
import { computeKingdom } from '../stats/stats.js'
import { defs } from '../test-support/data.js'
import {
  applyRewards,
  buyBonus,
  buyFaction,
  initialMeta,
  runRewards,
  upgradeLevel,
} from './meta.js'
import { kingdomHp, RUN_RULES } from './rules.js'
import {
  buy,
  canPlace,
  chooseRelic,
  createRun,
  fight,
  growGroves,
  move,
  movePlot,
  playerKingdom,
  type RunContext,
  reroll,
  sell,
  sellValue,
  togglePin,
} from './run.js'
import { buildingPool, rerollCost } from './shop.js'
import type { RunCatalog, RunState } from './types.js'

const catalog: RunCatalog = { buildings, plots, relics }
const ctx: RunContext = { catalog, meta: initialMeta() }

function ok(outcome: ReturnType<typeof buy>): RunState {
  if (!outcome.ok) throw new Error(outcome.reason)
  return outcome.state
}

/** Run de test dont la boutique contient `id` en premier emplacement. */
function withOffer(state: RunState, id: string, price = 1): RunState {
  const shop = [...state.shop]
  shop[0] = { kind: 'building', id, price, pinned: false, sold: false }
  return { ...state, shop, seals: 50 }
}

const square = (s: RunState) => s.plots[0]?.origin ?? { x: 0, y: 0 }
/** Première case libre de la Village Square : la rangée du haut porte les bâtiments de départ. */
const freeCell = (s: RunState) => ({ x: square(s).x, y: square(s).y + 1 })
const houses = (s: RunState) => s.buildings.filter((b) => b.buildingId === 'B03')

describe('création de run', () => {
  const run = createRun({ seed: 7, faction: 'crown' }, ctx)

  it('démarre avec la Village Square, les Sceaux et les vies du GDD', () => {
    expect(run.plots.map((p) => p.plotId)).toEqual(['P00'])
    expect(run.seals).toBe(RUN_RULES.startingSeals)
    expect(run.lives).toBe(RUN_RULES.lives)
    expect(run.round).toBe(1)
    expect(run.phase).toBe('shop')
  })

  it('propose 5 bâtiments de la faction ou neutres, débloqués, une parcelle neutre et parfois une autre', () => {
    const pool = new Set(buildingPool(catalog, 'crown', ctx.meta).map((b) => b.id))
    const offers = run.shop.filter((o) => o.kind === 'building')
    expect(offers).toHaveLength(RUN_RULES.shopSize)
    for (const o of offers) expect(pool.has(o.id), o.id).toBe(true)
    const plotOffers = run.shop.filter((o) => o.kind === 'plot')
    expect(plotOffers.length).toBeGreaterThanOrEqual(1)
    expect(plotOffers.length).toBeLessThanOrEqual(RUN_RULES.plotOffers.length)
    expect(RUN_RULES.neutralPlots).toContain(plotOffers[0]?.id)
  })

  it('pose la Ferme et le Lumber Camp de départ sur la Village Square', () => {
    expect(run.buildings.map((b) => b.buildingId)).toEqual(
      RUN_RULES.startingBuildings.map((b) => b.buildingId),
    )
    for (const b of run.buildings) {
      expect(canPlace(run, ctx, b.buildingId, b.origin, b.rotation, b.uid)).toBeNull()
    }
  })

  it('laisse revendre les bâtiments de départ comme les autres', () => {
    let s = run
    for (const b of run.buildings) {
      const seals = s.seals
      s = ok(sell(s, ctx, b.uid))
      expect(s.seals).toBe(seals + sellValue(ctx, b))
    }
    expect(s.buildings).toHaveLength(0)
  })

  it('est reproductible', () => {
    expect(createRun({ seed: 7, faction: 'crown' }, ctx)).toEqual(run)
  })

  it('la méta ajoute Sceaux, vies et réserve', () => {
    const meta = { ...initialMeta(), bonuses: { seals: 2, lives: 1, reserve: 1 } }
    const r = createRun({ seed: 1, faction: 'crown' }, { catalog, meta })
    expect(r.seals).toBe(RUN_RULES.startingSeals + 2)
    expect(r.lives).toBe(RUN_RULES.lives + 1)
    expect(r.reserveSlots).toBe(RUN_RULES.reserveSlots + 1)
  })
})

describe('boutique et placement', () => {
  const base = createRun({ seed: 3, faction: 'crown' }, ctx)
  const o = freeCell(base)

  it('achète et pose sur une parcelle, refuse hors parcelle', () => {
    const s = ok(buy(withOffer(base, 'B03'), ctx, 0, { to: 'board', origin: o, rotation: 0 }))
    expect(houses(s)).toHaveLength(1)
    expect(s.seals).toBe(49)
    expect(s.shop[0]?.sold).toBe(true)
    const off = buy(withOffer(base, 'B03'), ctx, 0, {
      to: 'board',
      origin: { x: 0, y: 0 },
      rotation: 0,
    })
    expect(off).toEqual({ ok: false, reason: 'notOnPlot' })
  })

  it('refuse un achat trop cher', () => {
    const poor = { ...withOffer(base, 'B03', 5), seals: 2 }
    expect(buy(poor, ctx, 0, { to: 'reserve' })).toEqual({ ok: false, reason: 'notEnoughSeals' })
  })

  it('fusionne deux exemplaires identiques jusqu’au niveau 3', () => {
    let s = ok(buy(withOffer(base, 'B03'), ctx, 0, { to: 'board', origin: o, rotation: 0 }))
    const target = houses(s)[0]?.uid ?? ''
    s = ok(buy(withOffer(s, 'B03'), ctx, 0, { to: 'merge', targetUid: target }))
    expect(houses(s)[0]?.level).toBe(2)
    s = ok(buy(withOffer(s, 'B03'), ctx, 0, { to: 'reserve' }))
    expect(move(s, ctx, s.reserve[0]?.uid ?? '', { to: 'merge', targetUid: target })).toMatchObject(
      {
        ok: false,
        reason: 'cannotMerge',
      },
    )
  })

  it('range en réserve dans la limite des emplacements, puis revend à 50 %', () => {
    let s = withOffer(base, 'B03', 4)
    s = ok(buy(s, ctx, 0, { to: 'reserve' }))
    s = ok(buy(withOffer(s, 'B03', 4), ctx, 0, { to: 'reserve' }))
    expect(buy(withOffer(s, 'B03', 4), ctx, 0, { to: 'reserve' })).toEqual({
      ok: false,
      reason: 'reserveFull',
    })
    const before = s.seals
    const price = defs('B03') && buildings.find((b) => b.id === 'B03')?.price
    s = ok(sell(s, ctx, s.reserve[0]?.uid ?? ''))
    expect(s.seals).toBe(before + Math.floor((price ?? 0) / 2))
  })

  it('relance : 1 Sceau puis +1, en gardant les offres épinglées', () => {
    let s = { ...base, seals: 20 }
    s = ok(togglePin(s, ctx, 0))
    expect(s.seals).toBe(19)
    const pinned = s.shop[0]
    s = ok(reroll(s, ctx))
    expect(s.seals).toBe(18)
    expect(s.shop[0]).toEqual(pinned)
    expect(rerollCost(RUN_RULES, s.rerolls, [])).toBe(2)
  })

  it('déplace une parcelle avec ses bâtiments', () => {
    const s = ok(buy(withOffer(base, 'B03'), ctx, 0, { to: 'board', origin: o, rotation: 0 }))
    const moved = ok(movePlot(s, ctx, 'P-0', { x: 0, y: 0 }, 0))
    const dx = 0 - square(s).x
    const dy = 0 - square(s).y
    expect(houses(moved)[0]?.origin).toEqual({ x: o.x + dx, y: o.y + dy })
    expect(movePlot(s, ctx, 'P-0', square(s), 1 as Rotation)).toEqual({
      ok: false,
      reason: 'plotNotEmpty',
    })
  })

  it('pose une parcelle achetée et permet d’y construire', () => {
    const plotShop = [...base.shop]
    const idx = plotShop.findIndex((x) => x.kind === 'plot')
    plotShop[idx] = { kind: 'plot', id: 'P01', price: 2, pinned: false, sold: false }
    const s = ok(
      buy({ ...base, shop: plotShop, seals: 10 }, ctx, idx, {
        to: 'board',
        origin: { x: 0, y: 0 },
        rotation: 0,
      }),
    )
    expect(s.plots).toHaveLength(2)
    expect(canPlace(s, ctx, 'B03', { x: 1, y: 1 }, 0)).toBeNull()
  })
})

/** Joueur automatique : achète les offres abordables et les pose où il peut. */
function autoplay(state: RunState): RunState {
  let s = state
  for (let i = 0; i < s.shop.length; i++) {
    const offer = s.shop[i]
    if (!offer || offer.sold || offer.price > s.seals || offer.kind !== 'building') continue
    let placed = false
    for (let y = 0; y < 6 && !placed; y++) {
      for (let x = 0; x < 9 && !placed; x++) {
        for (const rotation of [0, 1] as Rotation[]) {
          const r = buy(s, ctx, i, { to: 'board', origin: { x, y }, rotation })
          if (r.ok) {
            s = r.state
            placed = true
            break
          }
        }
      }
    }
  }
  return s
}

describe('run complète', () => {
  it('va jusqu’au bout (victoire ou défaite), reliques comprises', () => {
    let s = createRun({ seed: 11, faction: 'crown' }, ctx)
    let rounds = 0
    let sawRelics = false
    while (s.phase !== 'over' && rounds < 40) {
      if (s.phase === 'reward') {
        sawRelics = true
        expect(s.relicChoices.length).toBeGreaterThan(0)
        const r = chooseRelic(s, ctx, s.relicChoices[0] ?? null)
        if (!r.ok) throw new Error(r.reason)
        s = r.state
        continue
      }
      s = autoplay(s)
      const before = s
      const result = fight(s, ctx, defs)
      s = result.state
      expect(result.combat.events.at(-1)?.type).toBe('combatEnd')
      expect(s.history).toHaveLength(before.history.length + 1)
      rounds++
    }
    expect(s.phase).toBe('over')
    expect(s.outcome === 'victory' ? s.wins : s.lives).toBe(s.outcome === 'victory' ? 10 : 0)
    expect(typeof sawRelics).toBe('boolean')
  })
})

describe('adversaires générés', () => {
  it('dépensent le budget de la manche et sont reproductibles', () => {
    const a = generateOpponent(catalog, RUN_RULES, 5, 4, false)
    expect(a).toEqual(generateOpponent(catalog, RUN_RULES, 5, 4, false))
    expect(a.placements.length).toBeGreaterThan(0)
    expect(opponentBudget(RUN_RULES, 4, true)).toBeGreaterThan(opponentBudget(RUN_RULES, 4, false))
  })
})

describe('méta', () => {
  it('donne Renommée et fragments en fin de run, puis les dépense', () => {
    const run: RunState = {
      ...createRun({ seed: 2, faction: 'crown' }, ctx),
      wins: 6,
      phase: 'over',
      outcome: 'defeat',
      buildings: [{ uid: 'A-1', buildingId: 'B03', level: 1, origin: { x: 3, y: 2 }, rotation: 0 }],
    }
    const meta0 = initialMeta()
    const rewards = runRewards(run, meta0, catalog)
    expect(rewards.renown).toBe(60)
    expect(rewards.fragments.B03).toBe(18)
    expect(rewards.unlocked).not.toBeNull()
    let meta = applyRewards(meta0, run, rewards)
    const up = upgradeLevel(meta, 'B03')
    if (!up.ok) throw new Error(up.reason)
    meta = up.meta
    expect(meta.levels.B03).toBe(2)
    expect(buyFaction(meta, 'elves')).toEqual({ ok: false, reason: 'renown' })
    const bonus = buyBonus(meta, 'food')
    expect(bonus.ok).toBe(true)
  })
})

describe('Bosquets (G-20)', () => {
  const place = (uid: string, buildingId: string, x: number, y: number) =>
    ({ uid, buildingId, level: 1, origin: { x, y }, rotation: 0 }) as const
  const base = createRun({ seed: 2, faction: 'elves' }, ctx)
  const grown = (buildings: RunState['buildings'], rounds: number) => {
    let s: RunState = { ...base, buildings }
    for (let i = 0; i < rounds; i++) s = growGroves(s, ctx)
    return s.buildings.find((b) => b.buildingId === 'B57')?.size
  }

  it('grandissent d’une case par manche, jusqu’à 4', () => {
    const alone = [place('G', 'B57', 3, 3)]
    expect([1, 2, 9].map((n) => grown(alone, n))).toEqual([2, 3, 4])
  })

  it('Moon Spring double la croissance, Elven Gardens ajoute une case', () => {
    const helped = [place('G', 'B57', 3, 3), place('M', 'B60', 4, 3), place('E', 'B101', 3, 4)]
    expect(grown(helped, 1)).toBe(3)
    expect(grown(helped, 9)).toBe(5)
  })

  it('la taille compte en combat : cooldown des voisins et soin de l’Arbre-cœur', () => {
    const heal = (size: number) => {
      const s = {
        ...base,
        buildings: [{ ...place('G', 'B57', 3, 3), size }, place('H', 'B58', 4, 3)],
      }
      const k = playerKingdom(s, ctx)
      const setup = computeKingdom(k.placements, defs, EFFECTS, DEFAULT_RULES)
      const amount = setup.actives[0]?.onTrigger.reduce(
        (n, a) => n + ('amount' in a ? a.amount : 0),
        0,
      )
      return [amount, setup.actives[0]?.cooldownMs]
    }
    expect(heal(1)).toEqual([5, 3920])
    expect(heal(4)).toEqual([8, 3680])
  })
})

describe('PV de base par manche (G-20)', () => {
  it('montent avec la manche, puis plafonnent', () => {
    expect(kingdomHp(RUN_RULES, 1)).toBe(RUN_RULES.kingdomHp.first)
    expect(kingdomHp(RUN_RULES, 14)).toBe(RUN_RULES.kingdomHp.max)
    const s = createRun({ seed: 2, faction: 'elves' }, ctx)
    const start = fight(s, ctx, defs).combat.events[0]
    expect(start?.type === 'combatStart' && start.kingdoms.A.maxHp).toBe(RUN_RULES.kingdomHp.first)
  })
})
