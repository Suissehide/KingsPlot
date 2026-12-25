import type { ShapeId } from '../types.js'

/** Plateau 9×6 : x de 0 (gauche) à 8, y de 0 (haut) à 5 (rangée du bas). */
export const BOARD_WIDTH = 9
export const BOARD_HEIGHT = 6

export interface Cell {
  x: number
  y: number
}

/** Rotation par pas de 90° dans le sens horaire. */
export type Rotation = 0 | 1 | 2 | 3

/**
 * Cellules d'une forme, avant rotation, relatives au coin haut-gauche.
 * Convention : « LxH » = largeur × hauteur (2x1 est horizontal, 1x2 vertical).
 * Le L occupe 3 cases d'un carré 2×2 : haut-gauche, bas-gauche, bas-droite.
 */
const SHAPE_CELLS: Record<ShapeId, readonly Cell[]> = {
  '1x1': rect(1, 1),
  '2x1': rect(2, 1),
  '1x2': rect(1, 2),
  '3x1': rect(3, 1),
  '1x3': rect(1, 3),
  '2x2': rect(2, 2),
  '3x2': rect(3, 2),
  '3x3': rect(3, 3),
  L: [
    { x: 0, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
  ],
}

function rect(w: number, h: number): Cell[] {
  const cells: Cell[] = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells.push({ x, y })
  return cells
}

/** Cellules de la forme après rotation, renormalisées pour que le coin haut-gauche soit (0, 0). */
export function shapeCells(shape: ShapeId, rotation: Rotation = 0): Cell[] {
  let cells = SHAPE_CELLS[shape].map((c) => ({ ...c }))
  for (let r = 0; r < rotation; r++) cells = cells.map(({ x, y }) => ({ x: -y, y: x }))
  const minX = Math.min(...cells.map((c) => c.x))
  const minY = Math.min(...cells.map((c) => c.y))
  return cells
    .map(({ x, y }) => ({ x: x - minX, y: y - minY }))
    .sort((a, b) => a.y - b.y || a.x - b.x)
}

/** Empreinte absolue d'une forme posée à `origin` (coin haut-gauche de la boîte englobante). */
export function footprint(shape: ShapeId, origin: Cell, rotation: Rotation = 0): Cell[] {
  return shapeCells(shape, rotation).map(({ x, y }) => ({ x: x + origin.x, y: y + origin.y }))
}

export function inBounds({ x, y }: Cell): boolean {
  return x >= 0 && x < BOARD_WIDTH && y >= 0 && y < BOARD_HEIGHT
}

export function manhattan(a: Cell, b: Cell): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

const key = ({ x, y }: Cell) => y * BOARD_WIDTH + x

/** Une case est sur le bord du plateau. */
export function isEdgeCell({ x, y }: Cell): boolean {
  return x === 0 || y === 0 || x === BOARD_WIDTH - 1 || y === BOARD_HEIGHT - 1
}

export function isBottomRowCell({ y }: Cell): boolean {
  return y === BOARD_HEIGHT - 1
}

/** Un bâtiment posé sur le plateau. `uid` identifie l'instance (plusieurs fois le même bâtiment). */
export interface Placement {
  uid: string
  buildingId: string
  origin: Cell
  rotation: Rotation
  /** Niveau de fusion (1 à 3, G-12) ; 1 par défaut. */
  level?: number
  /** Niveau permanent de la méta (1 à 10) ; 1 par défaut. */
  permanentLevel?: number
  /** Taille d'un Bosquet, en cases (il grandit d'une manche à l'autre) ; 1 par défaut. */
  size?: number
}

export interface PlacedFootprint extends Placement {
  cells: Cell[]
}

export type PlacementError =
  | { kind: 'outOfBounds'; uid: string }
  | { kind: 'overlap'; uid: string; with: string }
  | { kind: 'duplicateUid'; uid: string }

/**
 * Index spatial d'un royaume : empreintes, requêtes de position (adjacent, rayon, ligne,
 * colonne, bord, rangée du bas).
 */
export class Board {
  readonly items: readonly PlacedFootprint[]
  private readonly byUid = new Map<string, PlacedFootprint>()
  /** Adjacences en plus de la géométrie (Dirt Road), dans les deux sens. */
  private readonly links = new Map<string, Set<string>>()

  private constructor(items: PlacedFootprint[], links: readonly (readonly [string, string])[]) {
    this.items = items
    for (const item of items) this.byUid.set(item.uid, item)
    for (const [a, b] of links) {
      if (a === b) continue
      if (!this.links.has(a)) this.links.set(a, new Set())
      if (!this.links.has(b)) this.links.set(b, new Set())
      this.links.get(a)?.add(b)
      this.links.get(b)?.add(a)
    }
  }

  /**
   * Construit le plateau ; lève une erreur si le placement est invalide. `links` : paires de
   * bâtiments qui comptent comme adjacents même sans se toucher (parcelle Dirt Road).
   */
  static create(
    placements: readonly Placement[],
    shapeOf: (buildingId: string) => ShapeId,
    links: readonly (readonly [string, string])[] = [],
  ): Board {
    const errors = Board.validate(placements, shapeOf)
    if (errors.length > 0) throw new Error(`Placement invalide : ${JSON.stringify(errors)}`)
    return new Board(
      placements.map((p) => ({
        ...p,
        cells: footprint(shapeOf(p.buildingId), p.origin, p.rotation),
      })),
      links,
    )
  }

  static validate(
    placements: readonly Placement[],
    shapeOf: (buildingId: string) => ShapeId,
  ): PlacementError[] {
    const errors: PlacementError[] = []
    const occupied = new Map<number, string>()
    const uids = new Set<string>()
    for (const p of placements) {
      if (uids.has(p.uid)) errors.push({ kind: 'duplicateUid', uid: p.uid })
      uids.add(p.uid)
      for (const cell of footprint(shapeOf(p.buildingId), p.origin, p.rotation)) {
        if (!inBounds(cell)) {
          errors.push({ kind: 'outOfBounds', uid: p.uid })
          break
        }
        const other = occupied.get(key(cell))
        if (other !== undefined) {
          errors.push({ kind: 'overlap', uid: p.uid, with: other })
          break
        }
        occupied.set(key(cell), p.uid)
      }
    }
    return errors
  }

  get(uid: string): PlacedFootprint {
    const item = this.byUid.get(uid)
    if (!item) throw new Error(`Bâtiment inconnu sur le plateau : ${uid}`)
    return item
  }

  /**
   * Bâtiments qui touchent l'empreinte par un des 4 voisins orthogonaux, plus ceux qui lui sont
   * reliés (même Dirt Road).
   */
  adjacent(uid: string): PlacedFootprint[] {
    const self = this.get(uid)
    const linked = this.links.get(uid)
    return this.items.filter(
      (o) =>
        o.uid !== uid &&
        (linked?.has(o.uid) || o.cells.some((c) => self.cells.some((s) => manhattan(c, s) === 1))),
    )
  }

  /** Bâtiments dont au moins une case est à distance de Manhattan ≤ n de l'empreinte. */
  withinRadius(uid: string, n: number): PlacedFootprint[] {
    const self = this.get(uid)
    return this.items.filter(
      (o) => o.uid !== uid && o.cells.some((c) => self.cells.some((s) => manhattan(c, s) <= n)),
    )
  }

  /** Bâtiments qui partagent au moins une ligne avec l'empreinte. */
  sameRow(uid: string): PlacedFootprint[] {
    const rows = new Set(this.get(uid).cells.map((c) => c.y))
    return this.items.filter((o) => o.uid !== uid && o.cells.some((c) => rows.has(c.y)))
  }

  /** Bâtiments qui partagent au moins une colonne avec l'empreinte. */
  sameColumn(uid: string): PlacedFootprint[] {
    const cols = new Set(this.get(uid).cells.map((c) => c.x))
    return this.items.filter((o) => o.uid !== uid && o.cells.some((c) => cols.has(c.x)))
  }

  /** Bâtiments qui occupent une case juste au-dessus de l'empreinte (ligne y − 1). */
  above(uid: string): PlacedFootprint[] {
    const self = this.get(uid)
    const own = new Set(self.cells.map(key))
    const targets = new Set(
      self.cells
        .map((c) => ({ x: c.x, y: c.y - 1 }))
        .filter((c) => !own.has(key(c)))
        .map(key),
    )
    return this.items.filter((o) => o.uid !== uid && o.cells.some((c) => targets.has(key(c))))
  }

  /** « Sur un bord » : au moins une case sur le bord du plateau. */
  onEdge(uid: string): boolean {
    return this.get(uid).cells.some(isEdgeCell)
  }

  /** « Entièrement sur un bord » : toutes les cases sur un même bord du plateau. */
  fullyOnEdge(uid: string): boolean {
    const cells = this.get(uid).cells
    return (
      cells.every((c) => c.x === 0) ||
      cells.every((c) => c.y === 0) ||
      cells.every((c) => c.x === BOARD_WIDTH - 1) ||
      cells.every((c) => c.y === BOARD_HEIGHT - 1)
    )
  }

  /** Au moins une case sur la rangée du bas. */
  onBottomRow(uid: string): boolean {
    return this.get(uid).cells.some(isBottomRowCell)
  }
}
