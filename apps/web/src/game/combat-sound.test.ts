import { simulateCombat } from '@kingsplot/engine'
import { describe, expect, it } from 'vitest'
import { buildingById } from './catalog'
import { combatCues, verdictCue, WEAPONS, weaponOf } from './combat-sound'
import { Playback } from './playback'

function playback(seed: number) {
  return new Playback(
    simulateCombat({
      seed,
      defs: buildingById,
      rules: { snapshotEveryTicks: 1 },
      a: { placements: [{ uid: 'A-1', buildingId: 'B11', origin: { x: 0, y: 5 }, rotation: 0 }] },
      b: { placements: [{ uid: 'B-1', buildingId: 'B18', origin: { x: 0, y: 0 }, rotation: 0 }] },
    }),
  )
}

const buildingOf = (uid: string) => (uid === 'A-1' ? 'B11' : 'B18')

describe('bruitages du combat', () => {
  it('lit les événements par tranche de ticks, sans trou ni doublon', () => {
    const p = playback(11)
    const all = p.eventsBetween(-1, p.totalTicks)
    const pieces = [
      ...p.eventsBetween(-1, 40),
      ...p.eventsBetween(40, 41.5),
      ...p.eventsBetween(41.5, p.totalTicks),
    ]
    expect(pieces).toEqual(all)
    expect(all).toEqual(p.result.events)
  })

  it('fait entendre les coups du côté de la cible, un seul son par type et par côté', () => {
    const p = playback(5)
    const kingdoms = p.frame(0).kingdoms
    const cues = combatCues(p.result.events, kingdoms, buildingOf)
    const keys = cues.map((c) => `${c.cue}${c.pan}`)
    expect(new Set(keys).size).toBe(keys.length)
    const hit = p.result.events.find((e) => e.type === 'hit' && e.hpDamage > 0)
    if (hit && hit.type === 'hit') {
      const target = hit.side === 'A' ? 'B' : 'A'
      const cue = combatCues([hit], kingdoms, buildingOf)[0]
      expect(cue?.cue).toBe(weaponOf(buildingOf(hit.uid)))
      expect(Math.sign(cue?.pan ?? 0)).toBe(target === 'A' ? -1 : 1)
      expect(cue?.intensity).toBeGreaterThan(0)
      expect(cue?.intensity).toBeLessThanOrEqual(1)
    }
  })

  it('donne à chaque bâtiment qui frappe le son de son arme', () => {
    expect(weaponOf('B10')).toBe('bow') // Archery Tower
    expect(weaponOf('B79')).toBe('boulder') // Trebuchet Yard
    expect(weaponOf('B87')).toBe('cannon') // Thunder Cannon
    expect(weaponOf('B105')).toBe('arcane') // Necromancer's Spire
    expect(weaponOf('B70')).toBe('spectre') // Bone Tower
    for (const id of Object.keys(WEAPONS)) expect(buildingById(id).damageMin).not.toBeNull()
  })

  it('pose le critique par-dessus l’arme et prévient quand ton royaume passe sous 25 % des PV', () => {
    const start = playback(5).frame(0).kingdoms
    const kingdoms = { ...start, A: { ...start.A, hp: start.A.maxHp * 0.2 } }
    const blow = (hpDamage: number) =>
      combatCues(
        [
          {
            type: 'hit',
            tick: 9,
            side: 'B',
            uid: 'A-1',
            crit: true,
            magic: false,
            damage: hpDamage,
            absorbed: 0,
            hpDamage,
          },
        ],
        kingdoms,
        buildingOf,
      ).map((c) => c.cue)
    expect(blow(start.A.maxHp * 0.1)).toEqual(['blade', 'crit', 'danger'])
    expect(blow(1)).toEqual(['blade', 'crit'])
  })

  it('termine sur la fanfare du vainqueur vu du joueur', () => {
    expect(verdictCue('A')).toBe('victory')
    expect(verdictCue('B')).toBe('defeat')
    expect(verdictCue('draw')).toBe('draw')
  })

  it('repère les coups critiques pour le temps d’arrêt', () => {
    const p = playback(3)
    const crits = p.result.events.filter(
      (e) => e.type === 'hit' && e.crit && e.hpDamage + e.absorbed > 0,
    )
    expect(p.critTicks).toEqual([...new Set(crits.map((e) => e.tick))])
  })
})
