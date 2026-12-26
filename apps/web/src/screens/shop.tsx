'use client'

import {
  buildingCells,
  buy as buyOffer,
  type Cell,
  canPlace,
  canPlacePlot,
  type Destination,
  EFFECTS,
  footprint,
  isEliteRound,
  modeOf,
  move as moveBuilding,
  movePlot as movePlotTo,
  nextRerollCost,
  opponentFor,
  type Rotation,
  RUN_RULES,
  type RunState,
  reachMatches,
  reachOf,
  roundIncome,
  runGoal,
  sellValue,
  startingLives,
} from '@kingsplot/engine'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BastionHp, WaveForecast } from '@/game/bastion'
import { nextRotation } from '@/game/board'
import { BuildingModel } from '@/game/building-model'
import { BuildingPreview, PlotPreview, type PriceTag } from '@/game/building-preview'
import {
  caravanLeaving,
  caravanStill,
  leaveDuration,
  MerchantWagon,
  Road,
  ShapeLoad,
  Wagon,
} from '@/game/caravan'
import { buildingById, plotColor, plotDef, relicDef } from '@/game/catalog'
import { CityStats, ProjectionLine } from '@/game/city-stats'
import { MiniKingdom } from '@/game/mini-kingdom'
import { RecipeNews } from '@/game/recipes'
import { type BoardPreview, type BoardReach, boardIndex, cellKey, RunBoard } from '@/game/run-board'
import { roundTitle, useContent, useT } from '@/i18n'
import { sfx } from '@/lib/sfx'
import { ctxOf, useGame } from '@/state/store'
import {
  HudCounter,
  Panel,
  PlateButton,
  RibbonButton,
  RoundButton,
  SealCoin,
} from '@/ui/components'
import { Icon, SpriteSymbol } from '@/ui/icon'
import { cx, RelicNiche } from '@/ui/kit'
import { passStandard } from '@/ui/standard-pass'
import { WorldBackdrop } from '@/ui/world'
import styles from './shop.module.css'

/** Ce que le joueur tient en main : une offre de la caravane, un bâtiment ou une parcelle. */
type Held =
  | { kind: 'offer'; index: number }
  | { kind: 'building'; uid: string }
  | { kind: 'plot'; uid: string }

/** Où un clic ou un lâcher peut tomber (attribut `data-target`). */
type Target =
  | {
      type: 'cell'
      cell: Cell
      /** Point visé dans la case, de 0 à 1 (gauche → droite, haut → bas), si connu. */
      at?: { fx: number; fy: number }
    }
  | { type: 'offer'; index: number }
  | { type: 'reserve' }
  | { type: 'reserveItem'; uid: string }
  | { type: 'merchant' }

function parseTarget(raw: string | undefined): Target | undefined {
  if (!raw) return undefined
  const [type, a, b] = raw.split(':')
  if (type === 'cell') return { type, cell: { x: Number(a), y: Number(b) } }
  if (type === 'offer') return { type, index: Number(a) }
  if (type === 'reserveItem' && a) return { type, uid: a }
  if (type === 'reserve' || type === 'merchant') return { type }
  return undefined
}

/** La cible sous cet élément ; une case retient aussi le point visé (bord pour le sol). */
function targetOf(el: HTMLElement | null | undefined, x?: number, y?: number): Target | undefined {
  const t = parseTarget(el?.dataset.target)
  if (el && t?.type === 'cell' && x !== undefined && y !== undefined) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) {
      t.at = { fx: (x - r.left) / r.width, fy: (y - r.top) / r.height }
    }
  }
  return t
}

function targetAt(x: number, y: number): Target | undefined {
  return targetOf(document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-target]'), x, y)
}

/**
 * Bande au bord d'une case, en fraction de case, où le clic prend le sol plutôt que le
 * bâtiment posé dessus : seulement sur les côtés extérieurs du bâtiment (le bloc et le
 * modèle laissent voir le sol sur cette bande).
 */
const PLOT_RIM = 0.2

const DRAG_THRESHOLD = 6

/** Pièce survolée : sa fiche s'ouvre près d'elle (`anchor`, en coordonnées de la fenêtre). */
interface Hovered {
  key: string
  kind: 'building' | 'plot'
  id: string
  level?: number
  /** Prix du chariot, ou valeur de revente d'une pièce possédée ; rien pour un sol posé. */
  price?: PriceTag
  anchor: { left: number; top: number; right: number; bottom: number }
}

const CARD_W = 300
const CARD_GAP = 14

/**
 * Fiche flottante : au-dessus de la pièce quand elle est dans le bas de l'écran (caravane),
 * sinon à côté (à droite, ou à gauche faute de place). Toujours dans la fenêtre.
 */
function HoverCard({ hovered, children }: { hovered: Hovered; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number }>()
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const h = el.offsetHeight
    const vw = window.innerWidth
    const vh = window.innerHeight
    const a = hovered.anchor
    const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max))
    let left: number
    let top: number
    if (a.top > vh * 0.55) {
      left = (a.left + a.right) / 2 - CARD_W / 2
      top = a.top - CARD_GAP - h
    } else {
      left = a.right + CARD_GAP
      if (left + CARD_W > vw - 8) left = a.left - CARD_GAP - CARD_W
      top = (a.top + a.bottom) / 2 - h / 2
    }
    setPos({ left: clamp(left, 8, vw - CARD_W - 8), top: clamp(top, 8, vh - h - 8) })
  }, [hovered])
  return (
    <div
      ref={ref}
      className={styles.hoverCard}
      style={{ width: CARD_W, left: pos?.left ?? -9999, top: pos?.top ?? 0 }}
      aria-live="polite"
    >
      {children}
    </div>
  )
}

/** Construction entre deux combats (maquette boutique.html). */
export function ShopScreen({ run, onPause }: { run: RunState; onPause: () => void }) {
  const meta = useGame((s) => s.meta)
  const options = useGame((s) => s.options)
  const store = useGame.getState
  const t = useT()
  const fight = useCallback(
    () => void passStandard(() => store().fight(), { title: t.run.toBattle }),
    [t],
  )
  const s_ = t.shop
  const content = useContent()
  const ctx = useMemo(() => ctxOf(meta), [meta])
  const index = useMemo(() => boardIndex(run, ctx), [run, ctx])

  const [held, setHeld] = useState<Held | null>(null)
  const [rotation, setRotation] = useState<Rotation>(0)
  const [hover, setHover] = useState<Cell>()
  const [ghost, setGhost] = useState<{ x: number; y: number }>()
  const [hovered, setHovered] = useState<Hovered>()
  const [pendingSell, setPendingSell] = useState<Held | null>(null)
  const heldRef = useRef(held)
  heldRef.current = held
  const press = useRef<{ x: number; y: number; picked: boolean; dragging: boolean } | null>(null)

  const owned = (uid: string) =>
    run.buildings.find((b) => b.uid === uid) ?? run.reserve.find((b) => b.uid === uid)

  /** Identité de la pièce en main : bâtiment ou parcelle, et son id de catalogue. */
  const heldPiece = (h: Held | null): { kind: 'building' | 'plot'; id: string } | undefined => {
    if (!h) return undefined
    if (h.kind === 'offer') {
      const offer = run.shop[h.index]
      return offer ? { kind: offer.kind, id: offer.id } : undefined
    }
    if (h.kind === 'building') {
      const b = owned(h.uid)
      return b ? { kind: 'building', id: b.buildingId } : undefined
    }
    const p = run.plots.find((x) => x.uid === h.uid)
    return p ? { kind: 'plot', id: p.plotId } : undefined
  }

  const pick = (h: Held) => {
    setHeld(h)
    sfx.play('pick')
    setPendingSell(null)
    setHovered(undefined)
    if (h.kind === 'building') {
      setRotation(run.buildings.find((b) => b.uid === h.uid)?.rotation ?? 0)
    } else if (h.kind === 'plot') {
      setRotation(run.plots.find((p) => p.uid === h.uid)?.rotation ?? 0)
    } else setRotation(0)
  }

  const release = useCallback(() => {
    setHeld(null)
    setGhost(undefined)
  }, [])

  /** Vrai si le point visé tombe sur le bord extérieur d'un bâtiment posé sur un sol. */
  const onPlotRim = (t: Extract<Target, { type: 'cell' }>): boolean => {
    const b = index.buildingAt(t.cell)
    if (!b || !t.at || !index.plotAt(t.cell)) return false
    const { x, y } = t.cell
    const outer = (dx: number, dy: number) => index.buildingAt({ x: x + dx, y: y + dy }) !== b
    return (
      (t.at.fy < PLOT_RIM && outer(0, -1)) ||
      (t.at.fx > 1 - PLOT_RIM && outer(1, 0)) ||
      (t.at.fy > 1 - PLOT_RIM && outer(0, 1)) ||
      (t.at.fx < PLOT_RIM && outer(-1, 0))
    )
  }

  /** Ce qu'on prend en cliquant sur une cible, main vide. */
  const pickable = (t: Target): Held | undefined => {
    switch (t.type) {
      case 'offer':
        return run.shop[t.index]?.sold ? undefined : { kind: 'offer', index: t.index }
      case 'reserveItem':
        return { kind: 'building', uid: t.uid }
      case 'cell': {
        const b = onPlotRim(t) ? undefined : index.buildingAt(t.cell)
        if (b) return { kind: 'building', uid: b }
        const p = index.plotAt(t.cell)
        return p ? { kind: 'plot', uid: p } : undefined
      }
      default:
        return undefined
    }
  }

  const sellNow = (h: Held) => {
    if (h.kind === 'building') store().sell(h.uid)
    else if (h.kind === 'plot') store().sellPlot(h.uid)
    setPendingSell(null)
  }

  /** Destination d'un bâtiment lâché sur une case : fusion avec un doublon, sinon le domaine. */
  const destinationAt = (h: Held, pieceId: string, cell: Cell): Destination => {
    const target = index.buildingAt(cell)
    const other = target ? owned(target) : undefined
    const self = h.kind === 'building' ? owned(h.uid) : undefined
    // Même bâtiment : on tente la fusion, le moteur refuse un niveau différent avec un message clair.
    if (other && other.uid !== self?.uid && other.buildingId === pieceId) {
      return { to: 'merge', targetUid: other.uid }
    }
    return { to: 'board', origin: cell, rotation }
  }

  /** Lâche la pièce tenue sur une cible. Rend vrai si la main est vidée. */
  const drop = (h: Held, t: Target): boolean => {
    const piece = heldPiece(h)
    if (!piece) return true
    const { buy, move, movePlot } = store()
    const mergeOrBoard = (cell: Cell) => destinationAt(h, piece.id, cell)

    switch (t.type) {
      case 'offer':
        if (h.kind === 'offer' && h.index !== t.index) {
          pick({ kind: 'offer', index: t.index })
          return false
        }
        return true
      case 'cell':
        if (h.kind === 'offer') return buy(h.index, mergeOrBoard(t.cell))
        if (h.kind === 'building') return move(h.uid, mergeOrBoard(t.cell))
        return movePlot(h.uid, t.cell, rotation)
      case 'reserve':
        if (piece.kind === 'plot') return false
        return h.kind === 'offer' ? buy(h.index, { to: 'reserve' }) : move(h.uid, { to: 'reserve' })
      case 'reserveItem': {
        if (piece.kind === 'plot') return false
        const dest: Destination = { to: 'merge', targetUid: t.uid }
        if (h.kind === 'building' && h.uid === t.uid) return true
        return h.kind === 'offer' ? buy(h.index, dest) : move(h.uid, dest)
      }
      case 'merchant':
        if (h.kind === 'offer') return true
        if (options.confirmSell) {
          setPendingSell(h)
          return true
        }
        sellNow(h)
        return true
    }
  }

  const activate = (t: Target) => {
    const h = heldRef.current
    if (!h) {
      const p = pickable(t)
      if (p) pick(p)
      return
    }
    if (drop(h, t)) release()
  }

  /** Fiche de la pièce sous cet élément (chariot, réserve, bâtiment ou sol du domaine), ou rien. */
  const hoverFor = (
    el: HTMLElement | null | undefined,
    x?: number,
    y?: number,
  ): Hovered | undefined => {
    const raw = el?.dataset.target
    const t = targetOf(el, x, y)
    if (!el || !raw || !t) return undefined
    const box = (r: DOMRect) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom })
    if (t.type === 'offer') {
      const offer = run.shop[t.index]
      if (!offer || offer.sold) return undefined
      const wagon = el.parentElement ?? el
      return {
        key: raw,
        kind: offer.kind,
        id: offer.id,
        price: {
          value: offer.price,
          kind: 'buy',
          base: (offer.kind === 'building' ? buildingById(offer.id) : plotDef(offer.id)).price,
        },
        anchor: box(wagon.getBoundingClientRect()),
      }
    }
    if (t.type === 'reserveItem') {
      const b = run.reserve.find((x) => x.uid === t.uid)
      if (!b) return undefined
      return {
        key: raw,
        kind: 'building',
        id: b.buildingId,
        level: b.level,
        price: { value: sellValue(ctx, b), kind: 'sell' },
        anchor: box(el.getBoundingClientRect()),
      }
    }
    if (t.type === 'cell') {
      // Ancre : l'emprise entière de la pièce, pour que la fiche ne saute pas de case en case
      const anchorOf = (cells: Cell[]) => {
        const rects = cells
          .map((c) => document.querySelector(`[data-target="cell:${c.x}:${c.y}"]`))
          .filter((x): x is Element => x !== null)
          .map((x) => x.getBoundingClientRect())
        if (rects.length === 0) return undefined
        return {
          left: Math.min(...rects.map((r) => r.left)),
          top: Math.min(...rects.map((r) => r.top)),
          right: Math.max(...rects.map((r) => r.right)),
          bottom: Math.max(...rects.map((r) => r.bottom)),
        }
      }
      // Un bâtiment passe devant le sol qui le porte, sauf sur son bord extérieur
      const uid = onPlotRim(t) ? undefined : index.buildingAt(t.cell)
      const b = uid ? run.buildings.find((x) => x.uid === uid) : undefined
      if (b) {
        const anchor = anchorOf(buildingCells(ctx, b))
        if (!anchor) return undefined
        return {
          key: `building:${b.uid}`,
          kind: 'building',
          id: b.buildingId,
          level: b.level,
          price: { value: sellValue(ctx, b, run.plots), kind: 'sell' },
          anchor,
        }
      }
      const plotUid = index.plotAt(t.cell)
      const p = plotUid ? run.plots.find((x) => x.uid === plotUid) : undefined
      if (!p) return undefined
      const anchor = anchorOf(footprint(plotDef(p.plotId).shape, p.origin, p.rotation))
      if (!anchor) return undefined
      return { key: `plot:${p.uid}`, kind: 'plot', id: p.plotId, anchor }
    }
    return undefined
  }

  const showHover = (el: HTMLElement | null | undefined, x?: number, y?: number) => {
    const next = heldRef.current ? undefined : hoverFor(el, x, y)
    setHovered((prev) => (prev?.key === next?.key ? prev : next))
  }

  // Glisser-déposer à la souris ou au doigt ; un appui sans mouvement vaut un clic.
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    const t = targetOf(
      (e.target as HTMLElement).closest<HTMLElement>('[data-target]'),
      e.clientX,
      e.clientY,
    )
    if (!t) return
    let picked = false
    if (!heldRef.current) {
      const p = pickable(t)
      if (p) {
        pick(p)
        heldRef.current = p
        picked = true
      }
    }
    press.current = { x: e.clientX, y: e.clientY, picked, dragging: false }
  }

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const p = press.current
      if (p && !p.dragging && Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_THRESHOLD) {
        p.dragging = true
      }
      if (!heldRef.current && !p && e.pointerType === 'mouse') {
        showHover(
          document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-target]'),
          e.clientX,
          e.clientY,
        )
      }
      if (heldRef.current) {
        const t = targetAt(e.clientX, e.clientY)
        setHover(t?.type === 'cell' ? t.cell : undefined)
        setGhost(p?.dragging ? { x: e.clientX, y: e.clientY } : undefined)
      }
    }
    const onUp = (e: PointerEvent) => {
      const p = press.current
      press.current = null
      setGhost(undefined)
      if (!p) return
      const h = heldRef.current
      if (!h) return
      if (p.picked && !p.dragging) return // simple clic : la pièce reste en main
      const t = targetAt(e.clientX, e.clientY)
      if (!t) {
        if (p.dragging) release()
        return
      }
      if (drop(h, t)) release()
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  })

  // Clavier : R pivote, Échap lâche (ou ouvre la pause), C lance le combat
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'r' || e.key === 'R') {
        setRotation((r) => nextRotation(r))
        if (heldRef.current) sfx.play('rotate')
      } else if (e.key === 'Escape') {
        if (heldRef.current) release()
        else onPause()
      } else if ((e.key === 'c' || e.key === 'C') && !heldRef.current) fight()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [release, onPause, fight])

  /** Activation au clavier (Entrée, Espace) : le pointeur passe par onPointerDown. */
  const onKeyActivate = (e: React.MouseEvent) => {
    if (e.detail !== 0) return
    const t = parseTarget((e.currentTarget as HTMLElement).dataset.target)
    if (t) activate(t)
  }

  const piece = heldPiece(held)
  const computePreview = (): BoardPreview | undefined => {
    if (!piece || !hover || !options.placementHints) return undefined
    if (piece.kind === 'plot') {
      const cells = footprint(plotDef(piece.id).shape, hover, rotation)
      const ignore = held?.kind === 'plot' ? held.uid : undefined
      return { cells, valid: canPlacePlot(run, ctx, piece.id, hover, rotation, ignore) === null }
    }
    const cells = footprint(buildingById(piece.id).shape, hover, rotation)
    const target = index.buildingAt(hover)
    const ignore = held?.kind === 'building' ? held.uid : undefined
    const other = target ? owned(target) : undefined
    if (other && other.uid !== ignore && other.buildingId === piece.id) {
      return { cells, valid: other.level < RUN_RULES.maxLevel }
    }
    return { cells, valid: canPlace(run, ctx, piece.id, hover, rotation, ignore) === null }
  }
  const preview = computePreview()

  /** La run telle qu'elle serait si l'on lâchait la pièce sur la case survolée (aperçu chiffré). */
  const computeProjected = (): RunState | undefined => {
    if (!held || !piece || !hover || !preview?.valid) return undefined
    const out =
      held.kind === 'plot'
        ? movePlotTo(run, ctx, held.uid, hover, rotation)
        : held.kind === 'offer'
          ? buyOffer(run, ctx, held.index, destinationAt(held, piece.id, hover))
          : moveBuilding(run, ctx, held.uid, destinationAt(held, piece.id, hover))
    return out.ok ? out.state : undefined
  }
  const projected = computeProjected()

  /** Portée : le bâtiment en main là où il serait posé, sinon le bâtiment posé survolé. */
  const computeReach = (): BoardReach | undefined => {
    let id: string | undefined
    let own: Cell[] | undefined
    let self: string | undefined
    if (piece?.kind === 'building') {
      if (!hover) return undefined
      id = piece.id
      own = footprint(buildingById(piece.id).shape, hover, rotation)
      self = held?.kind === 'building' ? held.uid : undefined
    } else if (!piece && hovered?.kind === 'building' && hovered.key.startsWith('building:')) {
      const b = run.buildings.find((x) => `building:${x.uid}` === hovered.key)
      if (!b) return undefined
      id = b.buildingId
      own = buildingCells(ctx, b)
      self = b.uid
    }
    if (!id || !own) return undefined
    const { cells, selectors } = reachOf(id, own, EFFECTS)
    if (cells.length === 0) return undefined
    const hits = new Set<string>()
    for (const c of cells) {
      const uid = index.buildingAt(c)
      const other = uid && uid !== self ? owned(uid) : undefined
      if (other && reachMatches(selectors, own, c, buildingById(other.buildingId))) {
        hits.add(cellKey(c))
      }
    }
    return { cells, hits }
  }
  const reach = computeReach()

  const reroll = nextRerollCost(run, ctx)

  // Nouvelle caravane : l'ancien convoi (marchand compris) repart vers la droite, puis la
  // relance a lieu et le nouveau convoi arrive par la gauche.
  const [leaving, setLeaving] = useState(false)
  const leaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(leaveTimer.current), [])
  const newCaravan = () => {
    if (leaving) return
    if (run.seals >= reroll) sfx.play('caravan')
    if (options.reducedMotion || run.seals < reroll) {
      store().reroll()
      return
    }
    release()
    setHovered(undefined)
    setPendingSell(null)
    setLeaving(true)
    leaveTimer.current = setTimeout(() => {
      store().reroll()
      setLeaving(false)
    }, leaveDuration(run.shop.length))
  }
  const earned = roundIncome(run, ctx)
  const maxLives = startingLives(ctx, modeOf(run))
  // L'adversaire ne dépend que de la graine et de la manche : inutile de le régénérer à chaque action
  // biome-ignore lint/correctness/useExhaustiveDependencies: voir ci-dessus
  const opponent = useMemo(() => opponentFor(run, ctx), [run.round, run.seed, run.eliteRound, ctx])
  const heldValue =
    held?.kind === 'building'
      ? (() => {
          const b = owned(held.uid)
          return b ? sellValue(ctx, b, run.plots) : 0
        })()
      : held?.kind === 'plot'
        ? Math.floor(
            plotDef(run.plots.find((p) => p.uid === held.uid)?.plotId ?? 'P00').price *
              RUN_RULES.sellRatio,
          )
        : undefined
  const ghostLabel = piece ? content.name(piece.id) : ''

  const merchantActive = Boolean(piece && held?.kind !== 'offer')
  const elite = isEliteRound(run, ctx)

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: délégation des pointeurs et du focus des pièces (boutons) de l'écran
    <div
      className={styles.screen}
      onPointerDown={onPointerDown}
      onPointerLeave={() => setHovered(undefined)}
      onFocus={(e) => showHover((e.target as HTMLElement).closest<HTMLElement>('[data-target]'))}
    >
      <WorldBackdrop scene="shop" />

      <header className={styles.hud}>
        <span className={styles.round}>{roundTitle(t, run.round, modeOf(run))}</span>
        <span
          className={styles.hearts}
          role="img"
          aria-label={t.roundResult.lives(run.lives, maxLives)}
        >
          {Array.from({ length: maxLives }, (_, i) => (
            <SpriteSymbol
              // biome-ignore lint/suspicious/noArrayIndexKey: cœurs fixes
              key={i}
              id={i < run.lives ? 'c-heart' : 'c-heart-empty'}
              width={24}
            />
          ))}
        </span>
        <HudCounter
          symbol="c-trophy"
          value={`${run.wins}/${runGoal(ctx, modeOf(run))}`}
          label={run.bastion ? t.bastion.goal : s_.wins}
        />
        <BastionHp run={run} />
        <span className={styles.opponent}>
          <span className={styles.opponentLabel}>{s_.nextOpponent}</span>
          <span
            className={styles.opponentBanner}
            style={{ background: `var(--kp-color-faction-${opponent.faction})` }}
          >
            <SpriteSymbol id={`banner-${opponent.faction}`} width={18} />
            {opponent.name}
            <small>{t.labels.factions[opponent.faction]}</small>
          </span>
          {elite && <span className={styles.elite}>{run.bastion ? t.bastion.boss : s_.elite}</span>}
        </span>
        <span className={styles.hudRight}>
          <span className={styles.treasury} title={s_.incomeTitle(earned.win, earned.loss)}>
            <SealCoin value={run.seals} size={52} label={s_.sealsInHand} />
            <span className={styles.treasuryText}>
              <span className={styles.treasuryLabel}>{s_.treasury}</span>
              <span className={styles.treasuryIncome}>{s_.income(earned.loss, earned.win)}</span>
            </span>
          </span>
          <RoundButton icon="pause" label={t.run.pause} onClick={onPause} />
        </span>
      </header>

      <div className={styles.middle}>
        <aside className={styles.left}>
          <section
            className={cx(
              styles.reserve,
              held && piece?.kind === 'building' && styles.reserveActive,
            )}
            aria-label={s_.reserve}
          >
            <span aria-hidden="true" className={cx(styles.tower, styles.towerTl)} />
            <span aria-hidden="true" className={cx(styles.tower, styles.towerTr)} />
            <span aria-hidden="true" className={cx(styles.tower, styles.towerBl)} />
            <span aria-hidden="true" className={cx(styles.tower, styles.towerBr)} />
            <h2 className={styles.reserveTitle}>
              <Icon name="crown" size={15} /> {s_.reserve}{' '}
              <span>
                {run.reserve.length}/{run.reserveSlots}
              </span>
            </h2>
            <div className={styles.slots} data-target="reserve">
              {Array.from({ length: run.reserveSlots }, (_, i) => {
                const b = run.reserve[i]
                if (!b) {
                  return (
                    <button
                      // biome-ignore lint/suspicious/noArrayIndexKey: emplacements fixes
                      key={`empty-${i}`}
                      type="button"
                      className={styles.slot}
                      data-target="reserve"
                      aria-label={s_.emptySlot}
                      onClick={onKeyActivate}
                    >
                      <Icon name="plus" size={20} />
                    </button>
                  )
                }
                const def = buildingById(b.buildingId)
                return (
                  <button
                    key={b.uid}
                    type="button"
                    data-target={`reserveItem:${b.uid}`}
                    className={cx(
                      styles.slot,
                      styles.slotFull,
                      held?.kind === 'building' && held.uid === b.uid && styles.liftedSlot,
                    )}
                    onClick={onKeyActivate}
                    aria-label={`${content.name(def.id)}, ${t.ui.level(b.level)}`}
                  >
                    <BuildingModel
                      building={def}
                      fallback={
                        <ShapeLoad
                          shape={def.shape}
                          color={`var(--kp-color-faction-${def.faction})`}
                        />
                      }
                    />
                    <span className={styles.slotName}>{content.name(def.id)}</span>
                    {b.level > 1 && (
                      <span className={styles.slotLevel}>{t.game.levelShort(b.level)}</span>
                    )}
                  </button>
                )
              })}
            </div>
          </section>
          {run.relics.length > 0 && (
            <section className={styles.relics} aria-label={s_.kingdomRelics}>
              <h2>{t.combat.relics}</h2>
              <div>
                {run.relics.map((id) => {
                  const r = relicDef(id)
                  return (
                    <RelicNiche
                      key={id}
                      mini
                      name={content.name(r.id)}
                      assetName={r.name}
                      category={r.category}
                      rarity={r.rarity}
                      effect={content.effect(r.id)}
                    />
                  )
                })}
              </div>
            </section>
          )}
        </aside>

        <main className={styles.domain}>
          <RunBoard
            run={run}
            ctx={ctx}
            preview={preview}
            reach={reach}
            held={held && held.kind !== 'offer' ? held.uid : undefined}
          />
          <p className={styles.hint}>
            {piece ? (
              <>
                <strong>{ghostLabel}</strong> {s_.inHand} · <kbd>R</kbd> {s_.rotate(rotation * 90)}{' '}
                · <kbd>{s_.escKey}</kbd> {s_.drop}
                {projected && (
                  <>
                    <br />
                    <ProjectionLine run={run} ctx={ctx} projected={projected} />
                  </>
                )}
              </>
            ) : (
              s_.hint
            )}
          </p>
          <RecipeNews run={projected ?? run} ctx={ctx} />
        </main>

        <aside className={styles.right}>
          <WaveForecast run={run} ctx={ctx} />
          {run.revealRound === run.round && (
            <Panel title={t.event.scout} className={styles.scout}>
              <p className={styles.scoutText}>
                {t.event.scoutDetail(opponent.name, opponent.placements.length)}
              </p>
              <MiniKingdom
                run={{
                  plots: [],
                  buildings: opponent.placements.map((p) => ({
                    uid: p.uid,
                    buildingId: p.buildingId,
                    level: p.level ?? 1,
                    origin: p.origin,
                    rotation: p.rotation,
                  })),
                }}
                cell={14}
                label={opponent.name}
              />
            </Panel>
          )}
          <CityStats run={run} ctx={ctx} projected={projected} />
        </aside>
      </div>

      <section className={styles.caravan} aria-label={s_.caravan}>
        <Road />
        <div
          className={cx(
            styles.wagons,
            options.reducedMotion && caravanStill,
            leaving && caravanLeaving,
          )}
        >
          {run.shop.map((offer, i) => (
            <Wagon
              // Nouvelle clé à chaque caravane (manche ou relance) : les chariots rejouent leur arrivée
              // biome-ignore lint/suspicious/noArrayIndexKey: un chariot est un emplacement fixe de la caravane
              key={`${run.round}-${run.shopRolls}-${i}`}
              index={i}
              order={run.shop.length - i}
              building={offer.kind === 'building' ? buildingById(offer.id) : undefined}
              plot={offer.kind === 'plot' ? plotDef(offer.id) : undefined}
              price={offer.price}
              sold={offer.sold}
              pinned={offer.pinned}
              gift={offer.gift}
              short={!offer.sold && offer.price > run.seals}
              held={held?.kind === 'offer' && held.index === i}
              pinLabel={offer.pinned ? s_.unpin : s_.pin(RUN_RULES.pinCost)}
              pinTitle={offer.pinned ? s_.pinnedTitle : s_.pinTitle(RUN_RULES.pinCost)}
              onActivate={onKeyActivate}
              onPin={() => store().togglePin(i)}
            />
          ))}
          <MerchantWagon key={`${run.round}-${run.shopRolls}`} active={merchantActive}>
            {merchantActive && heldValue !== undefined && !pendingSell && (
              <span className={styles.dropChip}>
                {s_.sell} <SealCoin value={`+${heldValue}`} size={30} />
              </span>
            )}
            {pendingSell ? (
              <span className={styles.confirm}>
                {s_.sellConfirm}
                <PlateButton small intent="buy" onClick={() => sellNow(pendingSell)}>
                  {s_.yes}
                </PlateButton>
                <PlateButton small onClick={() => setPendingSell(null)}>
                  {s_.no}
                </PlateButton>
              </span>
            ) : (
              <span className={styles.merchantTag}>
                {s_.buyback(Math.round(RUN_RULES.sellRatio * 100))}
              </span>
            )}
          </MerchantWagon>
        </div>
      </section>

      <footer className={styles.footer}>
        <PlateButton
          intent="reroll"
          icon="reroll"
          cost={reroll}
          disabled={leaving}
          onClick={newCaravan}
        >
          {s_.reroll}
        </PlateButton>
        <RibbonButton icon="sword" onClick={fight}>
          {t.sandbox.fight}
        </RibbonButton>
      </footer>

      {hovered && !held && (
        <HoverCard hovered={hovered}>
          {hovered.kind === 'building' ? (
            <BuildingPreview
              building={buildingById(hovered.id)}
              level={hovered.level}
              price={hovered.price}
            />
          ) : (
            <PlotPreview plot={plotDef(hovered.id)} price={hovered.price} />
          )}
        </HoverCard>
      )}

      {ghost && piece && (
        <div className={styles.ghost} style={{ left: ghost.x, top: ghost.y }} aria-hidden="true">
          <ShapeLoad
            shape={
              piece.kind === 'building' ? buildingById(piece.id).shape : plotDef(piece.id).shape
            }
            color={
              piece.kind === 'building'
                ? `var(--kp-color-faction-${buildingById(piece.id).faction})`
                : plotColor(piece.id)
            }
            terrain={piece.kind === 'plot'}
            rotation={rotation}
            cell="26px"
          />
          <span className={styles.ghostName}>{ghostLabel}</span>
        </div>
      )}
    </div>
  )
}
