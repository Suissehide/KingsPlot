import type { Action, Effect, EffectLibrary, Selector } from '../effects/types.js'
import { BOARD_HEIGHT, BOARD_WIDTH, type Cell, manhattan } from '../grid/grid.js'
import type { BuildingDef } from '../types.js'

/*
 * Portée d'un bâtiment, pour l'interface : les cases que regardent ses effets (auras, bonus
 * « par bâtiment voisin », écho, déclenchements). Calculée depuis la bibliothèque d'effets,
 * donc toujours d'accord avec ce que le combat applique. Les sélecteurs « toute la grille »
 * sont laissés de côté : ils ne désignent pas d'endroit.
 */

export interface Reach {
  /** Cases visées, hors empreinte du bâtiment, dans l'ordre ligne puis colonne. */
  cells: Cell[]
  /** Sélecteurs locaux des effets : un bâtiment visé doit en remplir au moins un. */
  selectors: Selector[]
}

function actionSelectors(a: Action): Selector[] {
  if (a.type === 'empower' || a.type === 'triggerBuildings') return [a.target]
  if (a.type === 'chance') return [...a.success, ...(a.failure ?? [])].flatMap(actionSelectors)
  return []
}

function selectorsOf(e: Effect): Selector[] {
  const out: Selector[] = []
  if ('target' in e) out.push(e.target)
  if ('per' in e && e.per) out.push(e.per)
  if ('action' in e) out.push(...actionSelectors(e.action))
  return out
}

function inArea(sel: Selector, own: readonly Cell[], c: Cell): boolean {
  switch (sel.area) {
    case 'adjacent':
      return own.some((s) => manhattan(s, c) === 1)
    case 'radius':
      return own.some((s) => manhattan(s, c) <= (sel.radius ?? 1))
    case 'sameRow':
      return own.some((s) => s.y === c.y)
    case 'sameColumn':
      return own.some((s) => s.x === c.x)
    case 'above':
      return own.some((s) => s.x === c.x && s.y - 1 === c.y)
    case 'grid':
      return false
  }
}

/** Cases visées par les effets d'un bâtiment posé sur `own` (empreinte). */
export function reachOf(buildingId: string, own: readonly Cell[], library: EffectLibrary): Reach {
  const selectors = (library[buildingId] ?? [])
    .flatMap(selectorsOf)
    .filter((s) => s.area !== 'grid')
  const mine = new Set(own.map((c) => `${c.x},${c.y}`))
  const cells: Cell[] = []
  for (let y = 0; y < BOARD_HEIGHT; y++) {
    for (let x = 0; x < BOARD_WIDTH; x++) {
      const c = { x, y }
      if (mine.has(`${x},${y}`)) continue
      if (selectors.some((s) => inArea(s, own, c))) cells.push(c)
    }
  }
  return { cells, selectors }
}

/**
 * Le bâtiment `def`, sur la case `c`, est-il visé par un de ces sélecteurs ? Filtres de tag,
 * d'ID et de faction ; la condition de position `where` n'est pas vérifiée ici.
 */
export function reachMatches(
  selectors: readonly Selector[],
  own: readonly Cell[],
  c: Cell,
  def: Pick<BuildingDef, 'id' | 'tags' | 'faction'>,
): boolean {
  return selectors.some((sel) => {
    if (!inArea(sel, own, c)) return false
    if (sel.buildingId !== undefined && def.id !== sel.buildingId) return false
    if (sel.buildingIds !== undefined && !sel.buildingIds.includes(def.id)) return false
    if (sel.tag !== undefined && !def.tags.includes(sel.tag)) return false
    if (sel.anyTag !== undefined && !sel.anyTag.some((t) => def.tags.includes(t))) return false
    if (sel.faction !== undefined && def.faction !== sel.faction) return false
    if (sel.notFaction !== undefined && def.faction === sel.notFaction) return false
    return true
  })
}
