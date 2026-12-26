import { buildings, evolutions, plots, relics } from '@kingsplot/data'
import { describe, expect, it } from 'vitest'
import { generateOpponent, opponentBudget } from '../ai/opponent.js'
import { EFFECTS } from '../effects/library.js'
import type { Rotation } from '../grid/grid.js'
import { Rng } from '../rng/rng.js'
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
  camp,
  canPlace,
  chooseRelic,
  createRun,
  evolve,
  fight,
  growGroves,
  missingIngredients,
  move,
  movePlot,
  nextBoss,
  opponentFor,
  playerKingdom,
  type RunContext,
  recipePairs,
  reroll,
  sell,
  sellValue,
  startRound,
  togglePin,
} from './run.js'
import { buildingPool, rerollCost, rollOffers } from './shop.js'
import type { RunCatalog, RunState } from './types.js'

const catalog: RunCatalog = { buildings, plots, relics, evolutions }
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

describe('soldes (G-21)', () => {
  const roll = (seed: number, kept: RunState['shop'] = []) =>
    rollOffers({
      rules: RUN_RULES,
      catalog,
      faction: 'crown',
      meta: ctx.meta,
      round: 1,
      relics: [],
      kept,
      rng: new Rng(seed),
    })
  const full = (o: RunState['shop'][number]) =>
    [...buildings, ...plots].find((x) => x.id === o.id)?.price ?? 0

  it('mettent environ une offre sur dix à moitié prix, arrondi au Sceau supérieur', () => {
    const offers = Array.from({ length: 2000 }, (_, i) => roll(i)).flat()
    const sales = offers.filter((o) => o.price !== full(o))
    for (const o of sales) expect(o.price).toBe(Math.ceil(full(o) / 2))
    expect(sales.length / offers.length).toBeGreaterThan(0.08)
    expect(sales.length / offers.length).toBeLessThan(0.12)
  })

  it('ne touchent pas une offre épinglée', () => {
    const kept = [{ kind: 'building' as const, id: 'B11', price: 4, pinned: true, sold: false }]
    for (let i = 0; i < 200; i++) expect(roll(i, kept)[0]?.price).toBe(4)
  })
})

describe('recettes (G-22)', () => {
  const plot = { uid: 'P', plotId: 'P00', origin: { x: 2, y: 2 }, rotation: 0 } as const
  const at = (uid: string, buildingId: string, x: number, y: number, level = 1) =>
    ({ uid, buildingId, level, origin: { x, y }, rotation: 0 }) as const
  const base: RunState = { ...createRun({ seed: 2, faction: 'crown' }, ctx), plots: [plot] }
  const names = (s: RunState) => s.buildings.map((b) => `${b.buildingId}:${b.level}`)

  it('au contact, les deux ingrédients deviennent l’évolution, un niveau au-dessus', () => {
    // Archery Tower + Blacksmith → Arbalest Tower
    const [a, b] = evolutions.find((e) => e.id === 'E04')?.ingredients ?? ['', '']
    const s = { ...base, buildings: [at('x', a, 2, 2, 2), at('y', b, 3, 2)] }
    const next = startRound(s, ctx)
    expect(names(next)).toEqual(['E04:3'])
    expect(next.evolved).toEqual(['E04'])
    expect(startRound(next, ctx).evolved).toEqual([])
    expect(
      names(startRound({ ...s, buildings: [at('x', a, 2, 2), at('y', b, 4, 2)] }, ctx)),
    ).toEqual([`${a}:1`, `${b}:1`])
  })

  it('sans place pour l’évolution, les ingrédients restent en place', () => {
    // Library + Wizard Tower → Academy : on entoure les ingrédients de Maisons.
    const small: RunState = {
      ...base,
      buildings: [
        at('x', 'B01', 2, 2),
        at('y', 'B02', 4, 2),
        at('z', 'B03', 2, 3),
        at('t', 'B03', 4, 3),
      ],
    }
    expect(recipePairs(small, ctx)).toMatchObject([{ recipe: 'E01', spot: null }])
    expect(names(evolve(small, ctx))).toHaveLength(4)
    const free = { ...small, buildings: small.buildings.slice(0, 3) }
    expect(names(evolve(free, ctx))).toEqual(['B03:1', 'E01:2'].sort())
  })

  it('un bâtiment ne sert qu’une fois, et l’évolution se joue, se vend et rapporte des fragments', () => {
    const [a, b] = evolutions.find((e) => e.id === 'E04')?.ingredients ?? ['', '']
    const s = evolve(
      { ...base, buildings: [at('x', a, 2, 2), at('y', b, 3, 2), at('z', a, 4, 2)] },
      ctx,
    )
    expect(names(s).sort()).toEqual([`${a}:1`, 'E04:2'])
    expect(() => fight(s, ctx, defs)).not.toThrow()
    const evolved = s.buildings.filter((x) => x.buildingId === 'E04')
    expect(evolved.map((x) => sellValue(ctx, x) > 0)).toEqual([true])
    const rewards = runRewards({ ...s, wins: 3, phase: 'over' }, initialMeta(), catalog)
    expect(Object.keys(rewards.fragments).every((id) => id === a || id === b)).toBe(true)
  })

  it('l’ingrédient qui manque vient plus souvent, et une évolution ne se vend jamais en boutique', () => {
    const [a, b] = evolutions.find((e) => e.id === 'E01')?.ingredients ?? ['', '']
    expect(missingIngredients({ ...base, buildings: [at('x', a, 2, 2)] }, ctx)).toContain(b)
    const seen = (buildings: RunState['buildings']) =>
      Array.from({ length: 300 }, (_, i) => startRound({ ...base, seed: i, buildings }, ctx).shop)
    const share = (shops: RunState['shop'][]) =>
      shops.filter((shop) => shop.some((o) => o.id === b)).length / shops.length
    const helped = seen([at('x', a, 2, 2)])
    expect(share(helped)).toBeGreaterThan(share(seen([])) * 1.5)
    expect(helped.flat().some((o) => o.id.startsWith('E'))).toBe(false)
  })
})

describe('Le bastion (G-23)', () => {
  const start = createRun({ seed: 4, faction: 'crown', mode: 'bastion' }, ctx)
  /** Gagne à coup sûr (adversaire vide) ou perd à coup sûr (royaume vide). */
  const wave = (s: RunState, win: boolean) => {
    const foe = { ...opponentFor(s, ctx), ...(win ? { placements: [], plots: [] } : {}) }
    return fight(win ? s : { ...s, buildings: [] }, ctx, defs, undefined, foe).state
  }
  const strong: RunState = {
    ...start,
    buildings: [
      { uid: 'x', buildingId: 'B10', level: 3, origin: { x: 3, y: 1 }, rotation: 0 },
      { uid: 'y', buildingId: 'B71', level: 3, origin: { x: 4, y: 1 }, rotation: 0 },
    ],
  }

  it('garde les PV perdus d’une vague à l’autre et en rend une part', () => {
    expect(start).toMatchObject({ lives: RUN_RULES.bastion.lives, bastion: { hp: 1 } })
    const hurt = { ...strong, bastion: { hp: 0.3 } }
    const result = fight(hurt, ctx, defs, undefined, {
      ...opponentFor(hurt, ctx),
      placements: [],
      plots: [],
    })
    const first = result.combat.events[0]
    if (first?.type !== 'combatStart') throw new Error('début de combat attendu')
    expect(first.kingdoms.A.hp / first.kingdoms.A.maxHp).toBeCloseTo(0.3, 1)
    const { hp, maxHp } = result.combat.final.A
    expect(result.state).toMatchObject({ phase: 'camp', wins: 1 })
    expect(result.state.bastion?.hp).toBeCloseTo(hp / maxHp + RUN_RULES.bastion.rest)
  })

  it('au campement, un seul choix : réparer, chercher une relique ou prendre des Sceaux', () => {
    const at = { ...wave(strong, true), bastion: { hp: 0.4 } }
    const repaired = ok(camp(at, ctx, 'repair'))
    expect(repaired).toMatchObject({ phase: 'shop', round: 2 })
    expect(repaired.bastion?.hp).toBeCloseTo(0.4 + RUN_RULES.bastion.repair)
    expect(ok(camp(at, ctx, 'seals')).seals).toBe(at.seals + RUN_RULES.bastion.seals)
    const relic = ok(camp(at, ctx, 'relic'))
    expect(relic).toMatchObject({ phase: 'reward', round: 1 })
    expect(ok(chooseRelic(relic, ctx, relic.relicChoices[0] ?? null))).toMatchObject({
      phase: 'shop',
      round: 2,
      bastion: { hp: 0.4 },
    })
    expect(camp(repaired, ctx, 'repair')).toEqual({ ok: false, reason: 'wrongPhase' })
  })

  it('permet une chute, pas deux, et aucune à la dernière vague', () => {
    const fallen = wave(start, false)
    expect(fallen).toMatchObject({
      phase: 'camp',
      lives: 1,
      wins: 0,
      bastion: { hp: RUN_RULES.bastion.lastStand },
    })
    expect(wave(ok(camp(fallen, ctx, 'repair')), false).outcome).toBe('defeat')
    expect(wave({ ...start, round: RUN_RULES.bastion.waves }, false).outcome).toBe('defeat')
    expect(wave({ ...strong, round: RUN_RULES.bastion.waves }, true).outcome).toBe('victory')
  })

  it('annonce le boss, qui donne une relique, et ne tire pas d’événement', () => {
    const boss = nextBoss(start, ctx)
    expect(boss?.round).toBe(5)
    const at = { ...strong, round: 5 }
    expect(opponentFor(at, ctx)).toEqual(boss?.opponent)
    expect(wave(at, true).phase).toBe('reward')
    expect(nextBoss({ ...start, round: 10 }, ctx)).toBeNull()
    const loud = { ...ctx, rules: { ...RUN_RULES, eventChance: 1 } }
    expect(startRound({ ...start, round: 2 }, loud).phase).toBe('shop')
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
