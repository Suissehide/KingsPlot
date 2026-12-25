/**
 * Recettes du laboratoire : les 14 évolutions du tableur, jouables avec des stats provisoires.
 * Le tableur donne la recette, la forme et le texte d'effet, pas les coûts, la précision ni les
 * critiques : ceux d'ici sont repris des ingrédients et restent à fixer par l'équilibrage.
 */
import { buildings, evolutions } from '@kingsplot/data'
import {
  type Action,
  buildingCells,
  type CatalogBuilding,
  type Cell,
  canPlace,
  EFFECTS,
  type Effect,
  type EffectLibrary,
  footprint,
  type PlacedBuilding,
  type Rotation,
  type RunContext,
  type RunState,
  type Selector,
  TOWERS,
} from '@kingsplot/engine'

const hit = (damage: number, accuracy: number, critChance = 0) => ({
  damageMin: damage,
  damageMax: damage,
  accuracy,
  critChance,
})
const near = (tag: Selector['tag']): Selector =>
  tag ? { area: 'adjacent', tag } : { area: 'grid' }
const status = (name: 'burn' | 'plague' | 'morale', amount: number): Action => ({
  type: 'applyStatus',
  status: name,
  amount,
  target: name === 'morale' ? 'self' : 'enemy',
})
const cost = (resource: 'food' | 'gold' | 'wood' | 'stone', amount: number) => ({
  resource,
  amount,
})

type Spec = { stats: Partial<CatalogBuilding>; effects?: Effect[] }
const production = (resource: 'food' | 'gold', perSecond: number): Spec['stats'] => ({
  trigger: 'production',
  production: [{ resource, perSecond }],
})
const active = (cooldown: number, rest: Partial<CatalogBuilding>): Spec['stats'] => ({
  trigger: 'active',
  cooldown,
  ...rest,
})

const SPECS: Record<string, Spec> = {
  E01: { stats: production('food', 1) },
  E02: {
    stats: active(4, { heal: 5 }),
    effects: [{ kind: 'maxHp', value: 3, per: near('housing') }],
  },
  E03: {
    stats: production('gold', 0.3),
    effects: [
      {
        kind: 'production',
        resource: 'gold',
        perSecond: 0.1,
        per: { area: 'radius', radius: 1, anyTag: ['commerce', 'housing'] },
      },
      { kind: 'combatStart', action: status('morale', 1) },
    ],
  },
  // « Ignore 2 Armure » : le moteur ne connaît qu'une part ignorée, d'où 30 %.
  E04: {
    stats: active(2, { ...hit(7, 0.9, 0.1), costs: [cost('wood', 1)] }),
    effects: [{ kind: 'damageType', armorPierce: 0.3 }],
  },
  E05: {
    stats: active(3, { ...hit(10, 1), costs: [cost('gold', 2)] }),
    effects: [
      { kind: 'damageType', magic: true },
      { kind: 'onHit', action: status('burn', 1) },
    ],
  },
  E06: {
    stats: active(2.5, { ...hit(7, 0.9, 0.1), costs: [cost('food', 2)] }),
    effects: [
      {
        kind: 'onHit',
        action: { type: 'chance', p: 1 / 3, success: [{ type: 'extraAttack' }] },
      },
    ],
  },
  E07: {
    stats: active(6, { ...hit(25, 0.8), costs: [cost('wood', 1), cost('gold', 1)] }),
    effects: [{ kind: 'onHit', action: status('burn', 3) }],
  },
  E08: {
    stats: active(4, { armor: 3, costs: [cost('stone', 1)] }),
    effects: [{ kind: 'combatStart', action: { type: 'gainArmor', amount: 14 } }],
  },
  E09: {
    stats: active(5, { heal: 4 }),
    effects: [{ kind: 'onTrigger', action: status('plague', 1) }],
  },
  E10: {
    stats: active(4, { ...hit(6, 1), costs: [cost('gold', 1)] }),
    effects: [
      { kind: 'damageType', magic: true },
      {
        kind: 'aura',
        target: { area: 'radius', radius: 2, tag: 'arcane' },
        mod: { stat: 'cooldownPct', value: -0.2 },
      },
    ],
  },
  E11: {
    stats: active(2, { ...hit(5, 0.9, 0.1), costs: [cost('wood', 1)] }),
    effects: [
      {
        kind: 'aura',
        target: { area: 'radius', radius: 2, buildingIds: TOWERS },
        mod: { stat: 'cooldownPct', value: -0.1 },
      },
    ],
  },
  E12: { stats: { ...production('food', 0.4), maxHp: 10 } },
  E13: {
    stats: production('gold', 0.2),
    effects: [{ kind: 'aura', target: near('military'), mod: { stat: 'damageFlat', value: 3 } }],
  },
  E14: {
    stats: active(5, { heal: 6 }),
    effects: [{ kind: 'combatStart', action: status('morale', 2) }],
  },
}

const base = new Map(buildings.map((b) => [b.id, b as unknown as CatalogBuilding]))
export const RECIPES = evolutions.map((e) => ({
  id: e.id,
  parts: e.ingredients as readonly string[],
}))

/** Les bâtiments évolués : jamais en boutique (`unlock` hors de la liste des débloqués). */
export const evolved: readonly CatalogBuilding[] = evolutions.map((e) => {
  const parts = e.ingredients.map((id) => base.get(id)).filter((b) => b !== undefined)
  const spec = SPECS[e.id]
  const first = parts[0]
  if (!first || !spec) throw new Error(`Recette incomplète : ${e.id}`)
  return {
    ...first,
    trigger: 'passive',
    cooldown: null,
    damageMin: null,
    damageMax: null,
    accuracy: null,
    critChance: null,
    heal: null,
    armor: null,
    maxHp: null,
    costs: [],
    production: [],
    ...spec.stats,
    id: e.id,
    name: e.resultName,
    shape: e.shape,
    rarity: 'epic',
    faction: 'neutral',
    unlock: 'renown',
    price: parts.reduce((sum, b) => sum + b.price, 0),
    tags: [...new Set(parts.flatMap((b) => b.tags))],
  } as CatalogBuilding
})
export const library: EffectLibrary = {
  ...EFFECTS,
  ...Object.fromEntries(Object.entries(SPECS).map(([id, s]) => [id, s.effects ?? []])),
}

const touch = (a: readonly Cell[], b: readonly Cell[]) =>
  a.some((c) => b.some((d) => Math.abs(c.x - d.x) + Math.abs(c.y - d.y) === 1))

export interface Pair {
  recipe: string
  a: PlacedBuilding
  b: PlacedBuilding
  /** Où ira le résultat, ou `null` s'il manque de la place. */
  spot: { origin: Cell; rotation: Rotation } | null
}

/** Recettes en place : deux ingrédients qui se touchent. Un bâtiment ne sert qu'une fois. */
export function pairs(run: RunState, ctx: RunContext): Pair[] {
  const used = new Set<string>()
  const out: Pair[] = []
  for (const { id, parts } of RECIPES) {
    for (const a of run.buildings.filter((x) => x.buildingId === parts[0])) {
      const cellsA = buildingCells(ctx, a)
      const b = run.buildings.find(
        (x) =>
          x.buildingId === parts[1] && !used.has(x.uid) && touch(cellsA, buildingCells(ctx, x)),
      )
      if (!b || used.has(a.uid)) continue
      used.add(a.uid).add(b.uid)
      out.push({ recipe: id, a, b, spot: spotFor(run, ctx, id, a, b) })
    }
  }
  return out
}

/** La place du résultat : celle qui recouvre le plus de cases des deux ingrédients. */
function spotFor(run: RunState, ctx: RunContext, id: string, a: PlacedBuilding, b: PlacedBuilding) {
  const free = {
    ...run,
    buildings: run.buildings.filter((x) => x.uid !== a.uid && x.uid !== b.uid),
  }
  const old = [...buildingCells(ctx, a), ...buildingCells(ctx, b)]
  const shape = evolved.find((x) => x.id === id)?.shape
  let best: Pair['spot'] = null
  let most = 0
  if (!shape) return best
  for (let y = 0; y < 6; y++)
    for (let x = 0; x < 9; x++)
      for (const rotation of [0, 1, 2, 3] as Rotation[]) {
        const cells = footprint(shape, { x, y }, rotation)
        const kept = cells.filter((c) => old.some((o) => o.x === c.x && o.y === c.y)).length
        if (kept <= most || canPlace(free, ctx, id, { x, y }, rotation)) continue
        most = kept
        best = { origin: { x, y }, rotation }
      }
  return best
}

/**
 * Après un combat : les paires en contact deviennent leur bâtiment évolué, un niveau au-dessus.
 * Au même niveau, il ne vaut pas mieux que ses deux ingrédients séparés (mesuré).
 */
export function fuse(run: RunState, ctx: RunContext): { run: RunState; made: string[] } {
  let next = run
  const made: string[] = []
  for (;;) {
    const p = pairs(next, ctx).find((x) => x.spot)
    if (!p?.spot) return { run: next, made }
    made.push(p.recipe)
    next = {
      ...next,
      buildings: [
        ...next.buildings.filter((x) => x.uid !== p.a.uid && x.uid !== p.b.uid),
        {
          uid: p.a.uid,
          buildingId: p.recipe,
          level: Math.min(3, Math.max(p.a.level, p.b.level) + 1),
          ...p.spot,
        },
      ],
    }
  }
}
