/** Page jouable du laboratoire de règles (assemblée par `build.ts`). */
import { contentEffect, contentName, contentProduction } from '@kingsplot/data'
import {
  buildingCells,
  buy,
  type CombatOrder,
  type CombatResult,
  canPlace,
  canPlacePlot,
  type Destination,
  footprint,
  type KingdomSnapshot,
  move,
  type Opponent,
  PLAYABLE_FACTIONS,
  type Placement,
  type PlayableFaction,
  plotCells,
  type Rotation,
  RUN_RULES,
  type RunOutcome,
  reroll,
  rerollCost,
  type Side,
  STATUSES,
  sell,
  sellValue,
} from '@kingsplot/engine'
import {
  battle,
  bossAt,
  type Camp,
  camp,
  cashOut,
  chooseFoe,
  ctx,
  defOf,
  dressShop,
  hasRecipes,
  isBoss,
  type LabState,
  MODES,
  type ModeId,
  nextCard,
  nextRound,
  ORDERS,
  type OrderId,
  order,
  redraw,
  scout,
  settle,
  start,
  TUNING,
  takeRelic,
} from './modes.js'
import { pairs, RECIPES } from './recipes.js'

const app = document.getElementById('app') as HTMLElement
const FACTIONS: Record<PlayableFaction, string> = {
  crown: 'Couronne',
  dwarves: 'Nains',
  elves: 'Elfes',
  necropolis: 'Nécropole',
}
const RES = { food: 'nourriture', gold: 'or', wood: 'bois', stone: 'pierre' } as const
const STATUS: Record<string, string> = {
  burn: 'Brûlure',
  plague: 'Peste',
  siege: 'Siège',
  morale: 'Moral',
  vigilance: 'Vigilance',
  smoke: 'Fumée',
  fervor: 'Ferveur',
}
const fr = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`
const nameOf = (id: string) => contentName(id, 'fr')
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

// ── Sauvegarde ───────────────────────────────────────────────────────────────────────────────

interface Note {
  games: number
  wins: number
  best: number
  /** Dernière note donnée : envie de rejouer, de 1 à 5. */
  again?: number
  control?: number
}
interface Saved {
  faction: PlayableFaction
  /** `bastion1` : notes de la première version du bastion, dont les règles ont changé. */
  notes: Partial<Record<ModeId | 'bastion1', Note>>
  version?: number
  game: LabState | null
}
const KEY = 'kingsplot-lab-1'
const saved: Saved = { faction: 'crown', notes: {}, game: null }
try {
  Object.assign(saved, JSON.parse(localStorage.getItem(KEY) ?? '{}'))
} catch {}
if (saved.version !== 2) {
  if (saved.notes.bastion) saved.notes.bastion1 = saved.notes.bastion
  delete saved.notes.bastion
  if (saved.game)
    saved.game = saved.game.mode === 'bastion' ? null : { ...saved.game, made: [], fallen: false }
  saved.version = 2
}
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved))
  } catch {}
}

// ── État de l'écran ──────────────────────────────────────────────────────────────────────────

type Held = { from: 'shop'; index: number } | { from: 'owned'; uid: string }
let held: Held | null = null
let rotation: Rotation = 0
let message = ''
let scouted = ''
let last: { combat: CombatResult; before: LabState; foe: Opponent } | null = null

const game = () => saved.game as LabState
function go(s: LabState | null): void {
  saved.game = s
  held = null
  message = ''
  save()
  render()
}
function act(r: RunOutcome, after?: (s: LabState) => LabState): void {
  if (!r.ok) {
    message = ERRORS[r.reason] ?? 'Impossible ici.'
    render()
    return
  }
  const s = { ...game(), run: r.state }
  // Le royaume a changé : l'estimation de l'éclaireur ne vaut plus.
  if (scouted) scouted = 'Ton royaume a changé depuis le dernier éclaireur.'
  go(after ? after(s) : s)
}
const ERRORS: Partial<Record<string, string>> = {
  notEnoughSeals: 'Pas assez de Sceaux.',
  notOnPlot: 'Il faut être entièrement sur une parcelle.',
  overlap: 'Une case est déjà occupée.',
  outOfBounds: 'Ça dépasse du domaine.',
  reserveFull: 'La réserve est pleine.',
  cannotMerge: 'Il faut le même bâtiment, au même niveau.',
}

// ── Morceaux d'écran ─────────────────────────────────────────────────────────────────────────

const byShape = (cells: readonly { x: number; y: number }[]) => {
  const xs = cells.map((c) => c.x)
  const ys = cells.map((c) => c.y)
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  const [w, h] = [Math.max(...xs) - x + 1, Math.max(...ys) - y + 1]
  return w * h === cells.length ? [{ x, y, w, h }] : cells.map((c) => ({ ...c, w: 1, h: 1 }))
}
function blocks(placements: readonly Placement[], side: string): string {
  return placements
    .map((p) => {
      const def = defOf(p.buildingId)
      return byShape(footprint(def.shape, p.origin, p.rotation))
        .map(
          (r, n) =>
            `<div class="b${held?.from === 'owned' && held.uid === p.uid && side === 'A' ? ' held' : ''}" data-b="${side}${p.uid}" style="--c:var(--${def.faction});grid-area:${r.y + 1}/${r.x + 1}/span ${r.h}/span ${r.w}">${n ? '' : esc(nameOf(p.buildingId))}${!n && (p.level ?? 1) > 1 ? ` <i>niv.${p.level}</i>` : ''}${!n && (p.size ?? 1) > 1 ? ` <i>×${p.size}</i>` : ''}</div>`,
        )
        .join('')
    })
    .join('')
}
function foeBoard(foe: Opponent): string {
  const plots = new Set((foe.plots ?? []).flatMap((p) => p.cells.map((c) => `${c.x},${c.y}`)))
  let cells = ''
  for (let y = 0; y < 6; y++)
    for (let x = 0; x < 9; x++)
      cells += `<div class="cell${plots.has(`${x},${y}`) ? ' plot' : ''}" style="grid-area:${y + 1}/${x + 1}"></div>`
  return `<div class="board">${cells}${blocks(foe.placements, 'B')}</div>`
}
/** Les bâtiments d'un adversaire, en toutes lettres. */
function roster(foe: Opponent): string {
  const count = new Map<string, number>()
  for (const p of foe.placements) {
    const level = (p.level ?? 1) > 1 ? ` niv.${p.level}` : ''
    const name = nameOf(p.buildingId) + level
    count.set(name, (count.get(name) ?? 0) + 1)
  }
  return `<p class="note">${esc([...count].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(', '))}</p>`
}
/** Ce que fait un bâtiment, en une ligne. */
function describe(id: string): string {
  const d = defOf(id)
  if (id.startsWith('E')) {
    const price = d.costs.map((c) => `${c.amount} ${RES[c.resource]}`).join(' et ')
    return `${contentEffect(id, 'fr')}${price ? ` Coûte ${price}.` : ''}`
  }
  const bits: string[] = []
  if (d.damageMax) bits.push(`${d.damageMin}–${d.damageMax} dégâts`)
  if (d.cooldown) bits.push(`toutes les ${fr(d.cooldown)} s`)
  if (d.costs.length)
    bits.push(`coûte ${d.costs.map((c) => `${c.amount} ${RES[c.resource]}`).join(' et ')}`)
  if (d.heal) bits.push(`soigne ${d.heal}`)
  if (d.armor) bits.push(`+${d.armor} Armure`)
  if (d.maxHp) bits.push(`+${d.maxHp} PV`)
  const made = contentProduction(id, 'fr')
  if (made) bits.push(made)
  return [bits.join(', '), contentEffect(id, 'fr')].filter(Boolean).join('. ')
}

/** Les recettes d'un bâtiment. En gras, celles dont on possède déjà l'autre ingrédient. */
function recipesOf(id: string): string {
  const { run, mode } = game()
  if (!hasRecipes(mode)) return ''
  const own = new Set([...run.buildings, ...run.reserve].map((b) => b.buildingId))
  const list = RECIPES.flatMap(({ id: result, parts: [a = '', b = ''] }) => {
    const other = a === id ? b : b === id ? a : ''
    if (!other) return []
    const text = `avec ${esc(nameOf(other))} : ${esc(nameOf(result))}`
    return [own.has(other) ? `<b class="hot">${text}</b>` : text]
  })
  return list.length ? `<span class="recipe">Recette ${list.join(' ; ')}</span>` : ''
}
/** Recettes prêtes à prendre au prochain combat, et celles qui viennent d'aboutir. */
function recipeNews(): string {
  const s = game()
  if (!hasRecipes(s.mode)) return ''
  const made = s.made.map(
    (id) => `<p class="hot">Nouveau : <b>${esc(nameOf(id))}</b>. ${describe(id)}</p>`,
  )
  const ready = pairs(s.run, ctx).map((p) => {
    const names = `${esc(nameOf(p.a.buildingId))} et ${esc(nameOf(p.b.buildingId))}`
    return p.spot
      ? `<p>${names} se touchent : ils deviendront <b>${esc(nameOf(p.recipe))}</b> après le combat.</p>`
      : `<p class="warn">${names} se touchent, mais il manque de la place pour ${esc(nameOf(p.recipe))}.</p>`
  })
  const all = [...made, ...ready].join('')
  return all && `<div class="info">${all}</div>`
}

function heldShape() {
  const s = game().run
  if (held?.from === 'shop') {
    const o = s.shop[held.index]
    return o && { kind: o.kind, id: o.id, level: 1, uid: '' }
  }
  if (held?.from === 'owned') {
    const uid = held.uid
    const b = [...s.buildings, ...s.reserve].find((x) => x.uid === uid)
    return b && { kind: 'building' as const, id: b.buildingId, level: b.level, uid }
  }
  return undefined
}

function myBoard(live: boolean): string {
  const { run } = game()
  const plots = plotCells(run, ctx)
  const piece = live ? heldShape() : undefined
  const targets = new Map<string, string>()
  for (const b of run.buildings)
    for (const c of buildingCells(ctx, b)) targets.set(`${c.x},${c.y}`, b.uid)
  let cells = ''
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 9; x++) {
      const key = `${x},${y}`
      const own = run.buildings.find((b) => b.uid === targets.get(key))
      let can = false
      if (piece?.kind === 'plot') can = !canPlacePlot(run, ctx, piece.id, { x, y }, rotation)
      else if (piece)
        can =
          !canPlace(run, ctx, piece.id, { x, y }, rotation, piece.uid) ||
          (own?.buildingId === piece.id &&
            own.uid !== piece.uid &&
            own.level < 3 &&
            own.level === piece.level)
      const label = `Case ${x + 1}-${y + 1}${own ? `, ${nameOf(own.buildingId)}` : ''}`
      cells += live
        ? `<button class="cell${plots.has(key) ? ' plot' : ''}${can ? ' can' : ''}" style="grid-area:${y + 1}/${x + 1}" data-cell="${key}" aria-label="${esc(label)}"></button>`
        : `<div class="cell${plots.has(key) ? ' plot' : ''}" style="grid-area:${y + 1}/${x + 1}"></div>`
    }
  }
  return `<div class="board">${cells}${blocks(run.buildings, 'A')}</div>`
}

function status(): string {
  const s = game()
  const { run, mode } = s
  const bits = [
    `${mode === 'bastion' ? 'Vague' : mode === 'route' ? 'Étape' : 'Manche'} <b>${run.round}${mode === 'route' ? `/${TUNING.route.steps}` : mode === 'bastion' ? `/${TUNING.bastion.goal}` : ''}</b>`,
  ]
  if (mode === 'route') bits.push(`Points <b>${s.points}/${TUNING.route.goal}</b>`)
  else if (mode === 'pari') bits.push(`Trésor <b>${s.pot}</b>`)
  else if (mode === 'bastion')
    bits.push(`PV du bastion <b>${Math.round(s.hp * 100)} %</b>`, s.fallen ? 'Dernière chance' : '')
  else
    bits.push(
      `Victoires <b>${run.wins}/${mode === 'temoin' || mode === 'recettes' ? RUN_RULES.winsToWin : TUNING.ordres.goal}</b>`,
    )
  if (mode !== 'bastion') bits.push(`Vies <b>${run.lives}</b>`)
  if (mode !== 'cartes') bits.push(`Sceaux <b>${run.seals}</b>`)
  const name = MODES.find((m) => m.id === mode)?.name ?? ''
  return `<header class="top"><h2>${name}</h2>${bits
    .filter(Boolean)
    .map((b) => `<span>${b}</span>`)
    .join('')}<button class="calm" data-do="home">Quitter</button></header>`
}

function home(): string {
  const cards = MODES.map((m) => {
    const n = saved.notes[m.id]
    const past = n
      ? `${plural(n.games, 'partie')}, ${endless(m.id) ? `record ${n.best}` : plural(n.wins, 'réussite')}`
      : 'Pas encore essayé'
    return `<article class="card"><h3>${m.name}</h3><p><b>${m.promise}</b></p><p>${m.rules}</p><div class="foot"><small>${past}${n?.again ? `<br>Envie d’y rejouer : ${n.again}/5` : ''}</small><button class="go" data-mode="${m.id}">Jouer</button></div></article>`
  }).join('')
  const resume = saved.game && saved.game.phase !== 'over'
  const rated = MODES.some((m) => saved.notes[m.id]?.again)
  return `<header><h1>Sept façons de régner</h1><p>Les mêmes bâtiments et les mêmes combats, sept jeux de règles. Essaie-les, puis note l’envie d’y revenir.</p></header>
  <div class="row"><label for="faction">Royaume</label><select id="faction">${PLAYABLE_FACTIONS.map((f) => `<option value="${f}"${f === saved.faction ? ' selected' : ''}>${FACTIONS[f]}</option>`).join('')}</select>${resume ? '<button class="ok" data-do="resume">Reprendre la partie en cours</button>' : ''}${rated ? '<button class="calm" data-do="copy">Copier mes notes</button>' : ''}<span role="status">${message}</span></div>
  <div class="cards">${cards}</div>`
}
const endless = (m: ModeId) => m === 'pari'

function path(): string {
  const s = game()
  const foes = s.foes
    .map((foe, n) => {
      const f = TUNING.route.foes[n]
      if (!f) return ''
      const gain = [
        plural(f.points, 'point'),
        f.seals ? `+${f.seals} Sceaux` : '',
        f.relic ? 'une relique' : '',
      ]
        .filter(Boolean)
        .join(', ')
      return `<article class="card"><h3>${f.label} : ${foe.name}</h3>${foeBoard(foe)}${roster(foe)}<p>${FACTIONS[foe.faction]}. Si tu gagnes : <b>${gain}</b>.</p><button class="${n === 2 ? 'go' : 'ok'}" data-foe="${n}">Défier ${foe.name}</button></article>`
    })
    .join('')
  const left = TUNING.route.steps - s.run.round + 1
  return `${status()}<h2>Qui veux-tu affronter ?</h2><p>Il te faut encore ${TUNING.route.goal - s.points} points en ${plural(left, 'étape')}. Tu prépareras ton royaume après avoir choisi.</p><div class="cards">${foes}</div>`
}

function shop(): string {
  const s = game()
  const { run, mode } = s
  const cards = mode === 'cartes'
  const piece = heldShape()
  const offers = run.shop
    .map((o, n) => {
      if (o.sold) return ''
      const b = o.kind === 'building' ? defOf(o.id) : undefined
      const p = ctx.catalog.plots.find((x) => x.id === o.id)
      const isHeld = held?.from === 'shop' && held.index === n
      const size = (b ?? p)?.shape ?? ''
      const onSale = hasRecipes(mode) && b && b.price > 1 && o.price <= Math.ceil(b.price / 2)
      return `<button class="offer${isHeld ? ' held' : ''}" data-offer="${n}" style="--c:var(--${b?.faction ?? 'plot'})"${o.price > run.seals ? ' disabled' : ''}><b>${esc(nameOf(o.id))}${cards ? '' : ` : ${plural(o.price, 'Sceau').replace('Sceaus', 'Sceaux')}`}</b><span>${b ? describe(o.id) : `Parcelle. ${contentEffect(o.id, 'fr')}`}</span>${b ? recipesOf(o.id) : ''}<small>${size}${onSale ? '. <b class="hot">Moitié prix</b>' : ''}</small></button>`
    })
    .join('')
  let hint = cards
    ? s.picked < TUNING.cartes.picks
      ? `Carte ${s.picked + 1} sur ${TUNING.cartes.picks} : prends-en une et pose-la.`
      : 'Tes trois cartes sont prises. Tu peux encore déplacer.'
    : 'Choisis une offre ou un bâtiment, puis une case.'
  let tools = ''
  if (piece) {
    hint = `${nameOf(piece.id)} : touche une case claire${piece.kind === 'building' ? ', ou un exemplaire identique pour fusionner' : ''}.`
    tools = `<button data-do="rotate">Pivoter</button>${piece.kind === 'building' ? '<button data-do="reserve">En réserve</button>' : ''}`
    if (held?.from === 'owned') {
      const uid = held.uid
      const b = [...run.buildings, ...run.reserve].find((x) => x.uid === uid)
      if (b)
        tools += `<button data-do="sell">${cards ? 'Démolir' : `Vendre ${sellValue(ctx, b, run.plots)}`}</button>`
    }
    tools += '<button class="calm" data-do="drop">Reposer</button>'
  }
  const ownedInfo =
    piece && held?.from === 'owned' ? `<p>${describe(piece.id)}</p>${recipesOf(piece.id)}` : ''
  const reserve = run.reserve
    .map(
      (b) =>
        `<button class="calm" data-reserve="${b.uid}">${esc(nameOf(b.buildingId))}${b.level > 1 ? ` niv.${b.level}` : ''}</button>`,
    )
    .join('')
  const foe = s.foes[s.foe]
  const cost = rerollCost(RUN_RULES, run.rerolls, run.relics)
  const side = `<div class="side">
    <div class="offers">${offers}</div>
    <div class="row">${
      cards
        ? s.picked < TUNING.cartes.picks
          ? `<button data-do="redraw"${s.redrawn ? ' disabled' : ''}>Repiocher (1 fois)</button><button class="calm" data-do="skip">Passer</button>`
          : ''
        : `<button data-do="reroll"${cost > run.seals ? ' disabled' : ''}>Nouvelle caravane (${cost})</button>`
    }</div>
    ${
      mode === 'route' && foe
        ? `<div class="info"><h3>En face : ${foe.name}</h3>${foeBoard(foe)}${roster(foe)}<div class="row"><button data-do="scout"${s.scouts ? '' : ' disabled'}>Envoyer un éclaireur (${s.scouts})</button></div><p role="status">${scouted}</p></div>`
        : ''
    }
    ${run.relics.length ? `<div class="info"><h3>Reliques</h3>${run.relics.map((r) => `<p><b>${esc(nameOf(r))}</b> : ${contentEffect(r, 'fr')}</p>`).join('')}</div>` : ''}
  </div>`
  return `${status()}<div class="play"><div class="side">${myBoard(true)}
    <p role="status">${message ? `<span class="warn">${message}</span>` : hint}</p>${ownedInfo}
    <div class="row">${tools}</div>
    ${recipeNews()}
    ${reserve ? `<div class="row"><span>Réserve</span>${reserve}</div>` : ''}
    <div class="row"><button class="go" data-do="fight"${cards && s.picked < TUNING.cartes.picks ? ' disabled' : ''}>Combattre</button></div></div>${side}${mode === 'bastion' && foe ? `<div class="side waves">${waves(foe)}</div>` : ''}</div>`
}

/** Le bastion : la vague qui arrive et le prochain boss. */
function waves(foe: Opponent): string {
  const { run } = game()
  const every = TUNING.bastion.bossEvery
  const next = Math.ceil((run.round + 1) / every) * every
  const card = (title: string, f: Opponent) =>
    `<div class="info"><h3>${title}</h3><p>${FACTIONS[f.faction]}</p>${foeBoard(f)}${roster(f)}</div>`
  return `${card(isBoss(run.round) ? 'Le boss est là' : 'La vague qui arrive', foe)}${next <= TUNING.bastion.goal ? card(`Boss de la vague ${next}`, bossAt(run, next)) : ''}`
}

/** Dégâts infligés par bâtiment d'un camp, les plus gros d'abord. */
function ledger(c: CombatResult, side: Side, placements: readonly Placement[]) {
  const sum = new Map<string, number>()
  const who = new Map(placements.map((p) => [p.uid, p.buildingId]))
  for (const e of c.events) {
    if (e.type !== 'hit' || e.side !== side) continue
    const id = who.get(e.uid)
    if (id) sum.set(id, (sum.get(id) ?? 0) + e.hpDamage)
  }
  return [...sum].sort((a, b) => b[1] - a[1]).slice(0, 3)
}
function report(): string {
  if (!last) return ''
  const { combat, before, foe } = last
  const { A, B } = combat.final
  const won = combat.winner === 'A'
  const mine = ledger(combat, 'A', before.run.buildings)
  const theirs = ledger(combat, 'B', foe.placements)
  const top = Math.max(1, ...[...mine, ...theirs].map((x) => x[1]))
  const bars = (list: [string, number][]) =>
    list.length
      ? `<div class="track">${list.map(([id, n]) => `<div><span>${esc(nameOf(id))}</span><u style="width:${(100 * n) / top}%"></u><b>${fr(n)}</b></div>`).join('')}</div>`
      : '<p>Aucun coup porté.</p>'
  const skipped = combat.events.filter((e) => e.type === 'skipped' && e.side === 'A')
  const lacks = new Map<string, number>()
  for (const e of skipped)
    if (e.type === 'skipped')
      for (const r of e.missing) lacks.set(RES[r], (lacks.get(RES[r]) ?? 0) + 1)
  const worst = [...lacks].sort((a, b) => b[1] - a[1])[0]
  const margin = won
    ? `Il te restait ${plural(Math.ceil(A.hp), 'PV').replace('PVs', 'PV')} sur ${A.maxHp}.`
    : `Il restait ${plural(Math.ceil(B.hp), 'PV').replace('PVs', 'PV')} sur ${B.maxHp} à ${foe.name}.`
  return `<p>${margin}${worst && worst[1] > 2 ? ` Tes bâtiments ont manqué de ${worst[0]} ${worst[1]} fois.` : ''}</p>
  <div class="cards"><div class="info"><h3>Tes meilleurs coups</h3>${bars(mine)}</div><div class="info"><h3>Ce qui t’a fait mal</h3>${bars(theirs)}</div></div>`
}

function after(): string {
  const s = game()
  const title = s.won ? 'Victoire' : last?.combat.winner === 'draw' ? 'Égalité' : 'Défaite'
  let choices = '<button class="go" data-do="next">Manche suivante</button>'
  if (s.mode === 'pari') {
    const pot = TUNING.pari.pot
    const gain = (pot[s.run.wins + 1] ?? 0) - (pot[s.run.wins] ?? 0)
    const risk = s.run.lives > 1 ? `la moitié de ton trésor` : `tout ton trésor`
    choices = `<p>La prochaine victoire ajoute <b>${gain}</b>. Une défaite emporte <b>${risk}</b>.</p><button class="ok" data-do="cash"${s.pot ? '' : ' disabled'}>Encaisser ${s.pot}</button><button class="go" data-do="next">Continuer</button>`
  } else if (s.mode === 'bastion') {
    const heal = Math.min(100, Math.round((s.hp + TUNING.bastion.repair) * 100))
    choices = `<p>${s.won ? '' : 'Les murs sont tombés, mais la garde a repris la place. La prochaine chute sera la dernière. '}Le bastion tient à ${Math.round(s.hp * 100)} %. Tu n’as le temps que pour une chose.</p><button class="ok" data-camp="repair">Réparer jusqu’à ${heal} %</button><button data-camp="relic">Chercher une relique</button><button data-camp="seals">Prendre ${TUNING.bastion.seals} Sceaux</button>`
  }
  return `${status()}<h1>${title}</h1>${report()}<div class="row">${choices}</div>`
}

function relic(): string {
  const { run } = game()
  return `${status()}${last ? `<h1>Victoire</h1>${report()}` : ''}<h2>Choisis une relique</h2><div class="cards">${run.relicChoices.map((r) => `<article class="card"><h3>${esc(nameOf(r))}</h3><p>${contentEffect(r, 'fr')}</p><button class="ok" data-relic="${r}">Prendre</button></article>`).join('')}</div><div class="row"><button class="calm" data-relic="">Aucune</button></div>`
}

const SCORE: Record<ModeId, (n: number) => string> = {
  temoin: (n) => `${plural(n, 'victoire')} sur ${RUN_RULES.winsToWin}`,
  recettes: (n) => `${plural(n, 'victoire')} sur ${RUN_RULES.winsToWin}`,
  route: (n) => `${plural(n, 'point')} sur ${TUNING.route.goal}`,
  pari: (n) => `${plural(n, 'couronne')} dans le coffre`,
  ordres: (n) => `${plural(n, 'victoire')} sur ${TUNING.ordres.goal}`,
  bastion: (n) => `${plural(n, 'vague')} repoussée${n > 1 ? 's' : ''} sur ${TUNING.bastion.goal}`,
  cartes: (n) => `${plural(n, 'victoire')} sur ${TUNING.cartes.goal}`,
}
function end(): string {
  const s = game()
  const n = saved.notes[s.mode]
  const { success, score } = s.result ?? { success: false, score: 0 }
  const scale = (key: 'again' | 'control', label: string) =>
    `<div class="row"><span>${label}</span>${[1, 2, 3, 4, 5].map((v) => `<button class="${n?.[key] === v ? 'ok' : 'calm'}" data-rate="${key}${v}" aria-pressed="${n?.[key] === v}">${v}</button>`).join('')}</div>`
  return `${status()}<h1>${s.mode === 'bastion' && !success ? 'Le bastion est tombé' : success ? 'Partie réussie' : 'Partie perdue'}</h1><p class="big">${SCORE[s.mode](score)}</p>${endless(s.mode) && n ? `<p>Ton record : ${n.best}.</p>` : ''}${report()}
  <div class="info">${scale('again', 'Envie d’en refaire une')}${scale('control', 'Impression de contrôler la partie')}<small class="note">1 : pas du tout, 5 : tout de suite. « Copier mes notes » est sur l’accueil.</small></div>
  <div class="row"><button class="go" data-mode="${s.mode}">Rejouer</button><button class="calm" data-do="home">Autre style</button></div>`
}

// ── Combat ───────────────────────────────────────────────────────────────────────────────────

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
function playFight(): void {
  const before = game()
  const foe = before.foes[before.foe]
  if (!foe) return
  const orders: CombatOrder[] = []
  let combat = battle(before)
  let tick = 0
  let speed = 2
  let paused = false
  let seen = 0
  let clock = performance.now()
  const canOrder = before.mode === 'ordres'
  const side = (id: Side, name: string, board: string) =>
    `<section><h3>${name}</h3><div class="bar${id === 'A' ? ' me' : ''}" id="hp${id}"><span></span></div>${board}<p class="note" id="st${id}"></p></section>`
  app.innerHTML = `${status()}<div class="row"><h2 id="time">0 s</h2>${[1, 2, 4].map((v) => `<button data-speed="${v}">×${v}</button>`).join('')}<button data-speed="0">Pause</button><button class="calm" data-speed="99">Passer</button></div>
  ${canOrder ? `<div class="row">${ORDERS.map((o) => `<button class="go" data-order="${o.id}" title="${o.text(before.run.round)}">${o.name}<br><small>${o.text(before.run.round)}</small></button>`).join('')}</div>` : ''}
  <div class="fight">${side('A', 'Ton royaume', myBoard(false))}${side('B', `${foe.name}, ${FACTIONS[foe.faction]}`, foeBoard(foe))}</div><ul class="log" id="log"></ul>`
  scrollTo(0, 0)
  const $ = (id: string) => document.getElementById(id) as HTMLElement
  const names = new Map<string, string>([
    ...before.run.buildings.map((b) => [`A${b.uid}`, nameOf(b.buildingId)] as const),
    ...foe.placements.map((b) => [`B${b.uid}`, nameOf(b.buildingId)] as const),
  ])
  const lines: string[] = []
  const log = (text: string) => {
    lines.unshift(`<li>${text}</li>`)
    lines.length = Math.min(lines.length, 5)
  }
  const flash = (id: string, cls: string) => {
    if (reduced) return
    for (const el of document.querySelectorAll(`[data-b="${CSS.escape(id)}"]`)) {
      el.classList.add(cls)
      setTimeout(() => el.classList.remove(cls), 160)
    }
  }
  const show = (id: Side, k: KingdomSnapshot) => {
    const bar = $(`hp${id}`)
    bar.style.setProperty('--v', `${(100 * k.hp) / k.maxHp}%`)
    ;(bar.firstElementChild as HTMLElement).textContent =
      `${Math.ceil(k.hp)} / ${k.maxHp} PV${k.armor ? `, ${Math.round(k.armor)} Armure` : ''}`
    const st = STATUSES.filter((s) => k.statuses[s] >= 1).map(
      (s) => `${STATUS[s] ?? s} ${Math.floor(k.statuses[s])}`,
    )
    const stock = Object.entries(RES).map(
      ([r, label]) => `${label} ${Math.floor(k.resources[r as keyof typeof RES])}`,
    )
    $(`st${id}`).textContent = [...stock, ...st].join(', ')
  }
  const finish = () => {
    cancelAnimationFrame(frame)
    app.onclick = click
    last = { combat, before, foe }
    const s = settle(before, combat)
    if (s.phase === 'over') {
      const n = saved.notes[s.mode] ?? { games: 0, wins: 0, best: 0 }
      saved.notes[s.mode] = record(n, s)
    }
    scouted = ''
    go(s)
    scrollTo(0, 0)
  }
  const step = (now: number) => {
    const dt = Math.min(100, now - clock)
    clock = now
    if (!paused) tick = Math.min(combat.ticks, tick + (dt / 100) * speed)
    for (; seen < combat.events.length; seen++) {
      const e = combat.events[seen]
      if (!e || e.tick > tick) break
      if (e.type === 'combatStart' || e.type === 'snapshot' || e.type === 'combatEnd') {
        show('A', e.kingdoms.A)
        show('B', e.kingdoms.B)
      } else if (e.type === 'trigger') flash(e.side + e.uid, 'fire')
      else if (e.type === 'skipped') flash(e.side + e.uid, 'dry')
      else if (e.type === 'hit')
        log(
          `<b style="color:${e.side === 'A' ? '#3c5a1c' : '#8b2416'}">${esc(names.get(e.side + e.uid) ?? '')}</b> ${e.crit ? 'frappe un coup critique' : 'touche'} : ${fr(e.hpDamage)} PV${e.absorbed ? `, ${fr(e.absorbed)} absorbés par l’Armure` : ''}`,
        )
    }
    $('log').innerHTML = lines.join('')
    $('time').textContent = `${Math.floor(tick / 10)} s${tick >= 300 ? ', tout s’embrase' : ''}`
    if (tick >= combat.ticks) {
      finish()
      return
    }
    frame = requestAnimationFrame(step)
  }
  app.onclick = (ev) => {
    const b = (ev.target as HTMLElement).closest('button')
    if (!b) return
    if (b.dataset.do === 'home') {
      cancelAnimationFrame(frame)
      app.onclick = click
      home_()
    } else if (b.dataset.speed) {
      const v = Number(b.dataset.speed)
      if (v === 0) {
        paused = !paused
        b.textContent = paused ? 'Reprendre' : 'Pause'
      } else if (v === 99) finish()
      else speed = v
    } else if (b.dataset.order) {
      const at = Math.floor(tick) + 1
      orders.push(order(b.dataset.order as OrderId, at, before.run.round))
      b.setAttribute('disabled', '')
      // Même graine : tout ce qui précède l'ordre est inchangé, seule la suite est rejouée.
      combat = battle(before, orders)
      log(`Ordre donné : ${b.firstChild?.textContent ?? ''}`)
    }
  }
  let frame = requestAnimationFrame((now) => {
    clock = now
    step(now)
  })
}
const record = (n: Note, s: LabState): Note => ({
  ...n,
  games: n.games + 1,
  wins: n.wins + (s.result?.success ? 1 : 0),
  best: Math.max(n.best, s.result?.score ?? 0),
})
function home_(): void {
  showHome = true
  message = ''
  render()
}

// ── Clics ────────────────────────────────────────────────────────────────────────────────────

let showHome = true
function put(x: number, y: number): void {
  const s = game()
  const own = s.run.buildings.find((b) => buildingCells(ctx, b).some((c) => c.x === x && c.y === y))
  const piece = heldShape()
  if (!held || !piece) {
    if (own) {
      held = { from: 'owned', uid: own.uid }
      rotation = own.rotation
    }
    message = ''
    render()
    return
  }
  const merge = piece.kind === 'building' && own?.buildingId === piece.id && own.uid !== piece.uid
  const to: Destination = merge
    ? { to: 'merge', targetUid: own.uid }
    : { to: 'board', origin: { x, y }, rotation }
  if (held.from === 'owned') act(move(s.run, ctx, held.uid, to))
  else
    act(
      buy(s.run, ctx, held.index, to),
      s.mode === 'cartes' ? (n) => nextCard(n, n.run) : undefined,
    )
}

function click(ev: Event): void {
  const b = (ev.target as HTMLElement).closest('button')
  if (!b) return
  const d = b.dataset
  const s = saved.game
  if (d.mode) {
    showHome = false
    last = null
    scouted = ''
    go(start(d.mode as ModeId, saved.faction, (Date.now() ^ (Math.random() * 1e9)) >>> 0))
    scrollTo(0, 0)
  } else if (d.do === 'resume') {
    showHome = false
    render()
  } else if (d.do === 'home') home_()
  else if (d.do === 'copy') {
    const old = { id: 'bastion1' as const, name: 'Le bastion (première version)' }
    const text = [...MODES, old]
      .flatMap((m) => {
        const n = saved.notes[m.id]
        return n
          ? [
              `${m.name} : ${plural(n.games, 'partie')}, envie ${n.again ?? '?'}/5, contrôle ${n.control ?? '?'}/5, ${m.id === 'pari' || m.id === 'bastion1' ? `record ${n.best}` : plural(n.wins, 'réussite')}`,
            ]
          : []
      })
      .join('\n')
    navigator.clipboard.writeText(text).then(
      () => {
        message = 'Notes copiées.'
        render()
      },
      () => {
        message = esc(text).replaceAll('\n', '<br>')
        render()
      },
    )
  } else if (!s) return
  else if (d.rate) {
    const key = d.rate.slice(0, -1) as 'again' | 'control'
    const n = saved.notes[s.mode]
    if (n) n[key] = Number(d.rate.slice(-1))
    save()
    render()
  } else if (d.foe) {
    scouted = ''
    go(chooseFoe(s, Number(d.foe)))
    scrollTo(0, 0)
  } else if (d.offer) {
    const index = Number(d.offer)
    held = held?.from === 'shop' && held.index === index ? null : { from: 'shop', index }
    rotation = 0
    message = ''
    render()
  } else if (d.reserve) {
    held = { from: 'owned', uid: d.reserve }
    rotation = 0
    render()
  } else if (d.cell) {
    const [x = 0, y = 0] = d.cell.split(',').map(Number)
    put(x, y)
  } else if (d.relic !== undefined) {
    last = null
    go(takeRelic(s, d.relic || null))
    scrollTo(0, 0)
  } else if (d.camp) {
    const next = camp(s, d.camp as Camp)
    last = null
    go(next)
    scrollTo(0, 0)
  } else if (d.do === 'rotate') {
    rotation = ((rotation + 1) % 4) as Rotation
    render()
  } else if (d.do === 'drop') {
    held = null
    render()
  } else if (d.do === 'reserve' && held) {
    const to = { to: 'reserve' } as const
    if (held.from === 'owned') act(move(s.run, ctx, held.uid, to))
    else
      act(
        buy(s.run, ctx, held.index, to),
        s.mode === 'cartes' ? (n) => nextCard(n, n.run) : undefined,
      )
  } else if (d.do === 'sell' && held?.from === 'owned') {
    const r = sell(s.run, ctx, held.uid)
    act(r, s.mode === 'cartes' ? (n) => ({ ...n, run: { ...n.run, seals: 0 } }) : undefined)
  } else if (d.do === 'reroll') act(reroll(s.run, ctx), dressShop)
  else if (d.do === 'redraw') go(redraw(s))
  else if (d.do === 'skip') go(nextCard(s, s.run))
  else if (d.do === 'scout') {
    const r = scout(s)
    if (!r) return
    const c = r.chance
    const word =
      c < 0.15
        ? 'Perdu d’avance.'
        : c < 0.4
          ? 'Défavorable : tu gagnerais une fois sur quatre environ.'
          : c < 0.62
            ? 'Incertain : une chance sur deux.'
            : c < 0.87
              ? 'Favorable : tu gagnerais trois fois sur quatre environ.'
              : 'Presque gagné.'
    go(r.state)
    scouted = word
    render()
  } else if (d.do === 'fight') playFight()
  else if (d.do === 'cash') {
    const done = cashOut(s)
    saved.notes.pari = record(saved.notes.pari ?? { games: 0, wins: 0, best: 0 }, done)
    go(done)
  } else if (d.do === 'next') {
    last = null
    go(nextRound(s))
    scrollTo(0, 0)
  }
}

function render(): void {
  const s = saved.game
  if (showHome || !s) {
    app.innerHTML = home()
    return
  }
  const focus = (document.activeElement as HTMLElement | null)?.dataset.cell
  app.innerHTML = { path, shop, after, relic, over: end }[s.phase]()
  if (focus) document.querySelector<HTMLElement>(`[data-cell="${focus}"]`)?.focus()
}

app.onclick = click
app.addEventListener('change', (e) => {
  const t = e.target as HTMLSelectElement
  if (t.id === 'faction') {
    saved.faction = t.value as PlayableFaction
    save()
  }
})
addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'r' && held && !showHome) {
    rotation = ((rotation + 1) % 4) as Rotation
    render()
  } else if (e.key === 'Escape' && held) {
    held = null
    render()
  }
})
render()
