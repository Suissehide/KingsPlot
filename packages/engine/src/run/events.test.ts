import { buildings, events, plots, relics } from '@kingsplot/data'
import { describe, expect, it } from 'vitest'
import { Rng } from '../rng/rng.js'
import { defs } from '../test-support/data.js'
import { drawEvent, eventSupported } from './events.js'
import { initialMeta } from './meta.js'
import { RUN_RULES } from './rules.js'
import {
  chooseRelic,
  createRun,
  eventChoiceBlocked,
  fight,
  isEliteRound,
  nextRerollCost,
  playerKingdom,
  type RunContext,
  reroll,
  resolveEvent,
  upgradeRun,
} from './run.js'
import type { RunCatalog, RunState } from './types.js'

const catalog: RunCatalog = { buildings, plots, relics, events }
const ctx: RunContext = { catalog, meta: initialMeta() }

function ok(outcome: ReturnType<typeof resolveEvent>): RunState {
  if (!outcome.ok) throw new Error(outcome.reason)
  return outcome.state
}

/** Run en manche 2 avec l'événement `id` en attente. */
function withEvent(id: string, patch: Partial<RunState> = {}): RunState {
  const run = createRun({ seed: 11, faction: 'crown' }, ctx)
  return { ...run, round: 2, phase: 'event', event: id, seenEvents: [id], ...patch }
}

describe('tirage des événements (G-18)', () => {
  const base = {
    rules: RUN_RULES,
    events,
    faction: 'crown' as const,
    seen: [] as string[],
  }

  it('jamais en manche 1, en élite ni deux manches de suite', () => {
    for (let seed = 0; seed < 50; seed++) {
      const rng = new Rng(seed)
      expect(drawEvent({ ...base, round: 1, elite: false, lastEventRound: 0, rng })).toBeNull()
      expect(drawEvent({ ...base, round: 3, elite: true, lastEventRound: 0, rng })).toBeNull()
      expect(drawEvent({ ...base, round: 5, elite: false, lastEventRound: 4, rng })).toBeNull()
    }
  })

  it('environ 35 % des manches possibles, dans la faction et la fenêtre de manches', () => {
    let drawn = 0
    const n = 2000
    for (let seed = 0; seed < n; seed++) {
      const e = drawEvent({
        ...base,
        round: 2,
        elite: false,
        lastEventRound: 0,
        rng: new Rng(seed),
      })
      if (!e) continue
      drawn++
      expect(e.faction === 'any' || e.faction === 'crown').toBe(true)
      expect(e.minRound).toBeLessThanOrEqual(2)
      expect(eventSupported(e)).toBe(true)
    }
    expect(drawn / n).toBeGreaterThan(0.3)
    expect(drawn / n).toBeLessThan(0.4)
  })

  it('les événements à modificateur ne sont pas tirés tant qu’ils ne sont pas codés', () => {
    expect(eventSupported(events.find((e) => e.id === 'V13') as never)).toBe(false)
    expect(eventSupported(events.find((e) => e.id === 'V18') as never)).toBe(true)
    expect(events.filter((e) => eventSupported(e as never)).length).toBe(18)
  })

  it('une run complète finit par croiser des événements', () => {
    let s = createRun({ seed: 3, faction: 'crown' }, ctx)
    let seen = 0
    for (let i = 0; i < 40 && s.phase !== 'over'; i++) {
      if (s.phase === 'event') {
        seen++
        const safe = [0, 1, 2].find((c) => !eventChoiceBlocked(s, ctx, c)) ?? 0
        s = ok(resolveEvent(s, ctx, safe))
      } else if (s.phase === 'reward') {
        s = ok(chooseRelic(s, ctx, s.relicChoices[0] ?? null))
      } else s = fight(s, ctx, defs).state
    }
    expect(seen).toBeGreaterThan(0)
  })
})

describe('choix des événements', () => {
  it('Marchand ambulant : 3 Sceaux contre un bâtiment Rare en réserve', () => {
    const s = ok(resolveEvent(withEvent('V01', { seals: 10 }), ctx, 0))
    expect(s.phase).toBe('shop')
    expect(s.seals).toBe(7)
    expect(s.reserve).toHaveLength(1)
    const b = buildings.find((x) => x.id === s.reserve[0]?.buildingId)
    expect(b?.rarity).toBe('rare')
  })

  it('refuse un choix trop cher, le choix sûr reste possible', () => {
    const s = withEvent('V01', { seals: 2 })
    expect(eventChoiceBlocked(s, ctx, 0)).toBe('notEnoughSeals')
    expect(ok(resolveEvent(s, ctx, 2)).seals).toBe(2)
  })

  it('réserve pleine : le bâtiment offert attend gratuitement dans la caravane', () => {
    const full = withEvent('V11', {
      reserve: [
        { uid: 'A-90', buildingId: 'B03', level: 1 },
        { uid: 'A-91', buildingId: 'B03', level: 1 },
      ],
    })
    const s = ok(resolveEvent(full, ctx, 0))
    const offer = s.shop.find((o) => o.gift)
    expect(offer).toMatchObject({ kind: 'building', id: 'B03', price: 0 })
    // Le cadeau survit aux relances
    const rerolled = ok(reroll({ ...s, seals: 10 }, ctx))
    expect(rerolled.shop.some((o) => o.gift && o.id === 'B03')).toBe(true)
  })

  it('Architecte : une parcelle commune offerte dans la caravane', () => {
    const s = ok(resolveEvent(withEvent('V04'), ctx, 0))
    const offer = s.shop.find((o) => o.gift)
    expect(offer?.kind).toBe('plot')
    expect(plots.find((p) => p.id === offer?.id)?.rarity).toBe('common')
  })

  it('Percepteur : céder le bâtiment le moins cher, jamais un bâtiment de départ', () => {
    const run = withEvent('V03')
    expect(eventChoiceBlocked(run, ctx, 1)).toBe('nothingToLose')
    const withHouse = { ...run, reserve: [{ uid: 'A-9', buildingId: 'B03', level: 1 }] }
    const s = ok(resolveEvent(withHouse, ctx, 1))
    expect(s.reserve).toHaveLength(0)
    expect(s.buildings.map((b) => b.uid)).toEqual(['A-1', 'A-2'])
  })

  it('Percepteur : le chasser rend le combat de la manche élite', () => {
    const s = ok(resolveEvent(withEvent('V03'), ctx, 2))
    expect(isEliteRound(s, ctx)).toBe(true)
  })

  it('Ruines : on ne risque pas sa dernière vie', () => {
    expect(eventChoiceBlocked(withEvent('V07', { lives: 1 }), ctx, 0)).toBe('notEnoughLives')
    const s = ok(resolveEvent(withEvent('V07', { lives: 3 }), ctx, 0))
    expect(s.eventResult?.lucky).not.toBeNull()
    if (s.eventResult?.lucky) {
      expect(s.phase).toBe('reward')
      expect(s.afterReward).toBe('shop')
      const back = ok(chooseRelic(s, ctx, s.relicChoices[0] ?? null))
      expect(back.phase).toBe('shop')
      expect(back.round).toBe(2)
    } else expect(s.lives).toBe(2)
  })

  it('Apprenti forgeron guidé : le bâtiment choisi monte de niveau', () => {
    const run = withEvent('V05', { seals: 10 })
    expect(() => ok(resolveEvent(run, ctx, 1))).toThrow()
    const s = ok(resolveEvent(run, ctx, 1, 'A-2'))
    expect(s.buildings.find((b) => b.uid === 'A-2')?.level).toBe(2)
    expect(s.seals).toBe(6)
  })

  it('Bosquet sacré : les Bosquets posés grandissent, refusé sans Bosquet', () => {
    const run = withEvent('V18')
    expect(eventChoiceBlocked(run, ctx, 0)).toBe('noGrove')
    const grove = { uid: 'G', buildingId: 'B57', level: 1, origin: { x: 3, y: 3 }, rotation: 0 }
    const s = ok(resolveEvent({ ...run, buildings: [...run.buildings, grove] } as RunState, ctx, 0))
    expect(s.buildings.find((b) => b.uid === 'G')?.size).toBe(3)
  })

  it('Épidémie : 4 Peste sur soi au prochain combat seulement', () => {
    const s = ok(resolveEvent(withEvent('V06'), ctx, 1))
    expect(playerKingdom(s, ctx).effects).toContainEqual({
      kind: 'combatStart',
      action: { type: 'applyStatus', status: 'plague', amount: 4, target: 'self' },
    })
    const after = fight(s, ctx, defs).state
    expect(after.combatBuffs).toHaveLength(0)
  })

  it('Moine errant : Moral pendant 3 combats ; aumône : 3 relances gratuites', () => {
    const host = ok(resolveEvent(withEvent('V15'), ctx, 0))
    expect(host.combatBuffs).toEqual([
      { effect: { kind: 'status', status: 'morale', amount: 2 }, combats: 3 },
    ])
    const alms = ok(resolveEvent(withEvent('V15', { seals: 5 }), ctx, 1))
    expect(nextRerollCost(alms, ctx)).toBe(0)
    const once = ok(reroll(alms, ctx))
    expect(once.freeRerolls).toBe(2)
    expect(once.seals).toBe(3)
    expect(once.rerolls).toBe(0)
  })

  it('Décret royal : −1 Sceau sur les bâtiments de la Couronne pendant la manche', () => {
    const run = withEvent('V16')
    const crown = (s: RunState) =>
      s.shop.filter(
        (o) => o.kind === 'building' && buildings.find((b) => b.id === o.id)?.faction === 'crown',
      )
    const s = ok(resolveEvent(run, ctx, 0))
    for (const o of crown(s)) {
      const before = run.shop.find((x) => x.id === o.id && x.kind === 'building')
      if (before) expect(o.price).toBe(Math.max(0, before.price - 1))
    }
    expect(s.discount).toEqual({ faction: 'crown', amount: 1, round: 2 })
  })

  it('Rapport d’éclaireur : révèle l’adversaire de la manche', () => {
    const s = ok(resolveEvent(withEvent('V12'), ctx, 0))
    expect(s.revealRound).toBe(2)
  })
})

describe('sauvegardes', () => {
  it('une run de la version 1 reçoit les champs des événements', () => {
    const run = createRun({ seed: 1, faction: 'crown' }, ctx)
    const {
      event: _e,
      lastEventRound: _l,
      seenEvents: _s,
      eventResult: _r,
      afterReward: _a,
      combatBuffs: _c,
      freeRerolls: _f,
      discount: _d,
      eliteRound: _el,
      revealRound: _rv,
      ...old
    } = run
    const upgraded = upgradeRun({ ...old, version: 1 } as never)
    expect(upgraded).toEqual(run)
  })
})
