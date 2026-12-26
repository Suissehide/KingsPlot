'use client'

import { contentName } from '@kingsplot/data'
import {
  abandon,
  applyRewards,
  type BonusId,
  buy,
  buyBonus,
  buyFaction,
  buyUnlock,
  type CampChoice,
  type CombatResult,
  camp,
  chooseRelic,
  createRun,
  type Destination,
  fight,
  initialMeta,
  type MetaOutcome,
  type MetaState,
  move,
  movePlot,
  type Opponent,
  type PlacedBuilding,
  type PlayableFaction,
  type Rotation,
  type RunContext,
  type RunError,
  type RunMode,
  type RunOutcome,
  type RunRewards,
  type RunState,
  reroll,
  resolveEvent,
  runRewards,
  sell,
  sellPlot,
  togglePin,
  upgradeLevel,
  upgradeRun,
} from '@kingsplot/engine'
import { create } from 'zustand'
import { buildingById, runCatalog } from '@/game/catalog'
import { detectLocale, type Locale, messagesFor } from '@/i18n/messages'
import { type Cue, sfx } from '@/lib/sfx'
import { load, save } from './storage'

export interface Options {
  volume: { master: number; music: number; effects: number }
  /** Son coupé (bouton du combat), sans perdre les réglages de volume. */
  muted: boolean
  combatSpeed: 1 | 2 | 4
  damageNumbers: boolean
  placementHints: boolean
  confirmSell: boolean
  reducedMotion: boolean
  /** Langue de l'interface et des textes du jeu. */
  locale: Locale
}

export const DEFAULT_OPTIONS: Options = {
  volume: { master: 0.8, music: 0.6, effects: 0.9 },
  muted: false,
  combatSpeed: 1,
  damageNumbers: true,
  placementHints: true,
  confirmSell: false,
  reducedMotion: false,
  locale: 'fr',
}

/** Dernier combat joué, gardé en mémoire pour la relecture (pas sauvegardé). */
export interface LastCombat {
  result: CombatResult
  opponent: Opponent
  /** Royaume du joueur au moment du combat. */
  buildings: PlacedBuilding[]
  round: number
  sealsGained: number
  lifeLost: boolean
  won: boolean
  draw: boolean
}

/** Bilan d'une run terminée, pour l'écran de fin et le décor du menu. */
export interface RunSummary {
  run: RunState
  rewards: RunRewards
}

interface GameState {
  hydrated: boolean
  meta: MetaState
  run: RunState | null
  options: Options
  lastCombat: LastCombat | null
  summary: RunSummary | null
  /** Message d'erreur de la dernière action refusée. */
  notice: string | null

  hydrate: () => Promise<void>
  newRun: (faction: PlayableFaction, mode?: RunMode) => void
  act: (fn: (run: RunState, ctx: RunContext) => RunOutcome) => boolean
  buy: (index: number, dest: Destination) => boolean
  move: (uid: string, dest: Destination) => boolean
  movePlot: (uid: string, origin: { x: number; y: number }, rotation: Rotation) => boolean
  sell: (uid: string) => boolean
  sellPlot: (uid: string) => boolean
  reroll: () => boolean
  togglePin: (index: number) => boolean
  fight: () => void
  dismissCombat: () => void
  chooseRelic: (id: string | null) => void
  /** Le bastion : choix entre deux vagues. */
  camp: (choice: CampChoice) => void
  /** Choix `index` de l'événement en attente ; `targetUid` pour un niveau au choix. */
  resolveEvent: (index: number, targetUid?: string) => boolean
  abandon: () => void
  finishRun: () => void
  meta_: (fn: (meta: MetaState) => MetaOutcome) => boolean
  buyFaction: (f: PlayableFaction) => boolean
  buyUnlock: (id: string) => boolean
  upgradeLevel: (id: string) => boolean
  buyBonus: (id: BonusId) => boolean
  setOptions: (patch: Partial<Options>) => void
  importSave: (json: string) => boolean
  exportSave: () => string
  clearNotice: () => void
}

/** Message d'une action refusée, dans la langue choisie. */
type MetaError = Extract<MetaOutcome, { ok: false }>['reason']

function errorText(locale: Locale, reason: RunError | MetaError): string {
  return messagesFor(locale).errors[reason]
}

/** Ce qu'un événement a donné, en une phrase (toast après le choix). */
function eventNotice(locale: Locale, result: NonNullable<RunState['eventResult']>): string {
  const e = messagesFor(locale).event
  const names = (ids: string[]) => ids.map((id) => contentName(id, locale)).join(', ')
  const parts: string[] = []
  if (result.lucky !== null) parts.push(result.lucky ? e.lucky : e.unlucky)
  if (result.gained.length > 0) parts.push(e.gained(names(result.gained)))
  if (result.levelled.length > 0) parts.push(e.levelled(names(result.levelled)))
  if (result.lost.length > 0) parts.push(e.lost(names(result.lost)))
  return parts.length > 0 ? parts.join(' ') : e.done
}

export const ctxOf = (meta: MetaState): RunContext => ({ catalog: runCatalog, meta })

function persist(state: Pick<GameState, 'meta' | 'run' | 'options' | 'summary'>) {
  void save('meta', state.meta)
  void save('run', state.run ?? undefined)
  void save('options', state.options)
  void save('summary', state.summary ?? undefined)
}

/** Bruitage d'une pièce selon l'endroit où elle arrive. */
const LANDING = { board: 'place', reserve: 'pick', merge: 'merge' } as const satisfies Record<
  Destination['to'],
  Cue
>

/** Fait entendre une action réussie (un refus a déjà son bruitage) et rend son résultat. */
function heard(done: boolean, ...cues: Cue[]): boolean {
  if (done) for (const cue of cues) sfx.play(cue)
  return done
}

export const useGame = create<GameState>((set, get) => {
  const commit = (patch: Partial<GameState>) => {
    set(patch)
    persist(get())
  }

  return {
    hydrated: false,
    meta: initialMeta(),
    run: null,
    options: DEFAULT_OPTIONS,
    lastCombat: null,
    summary: null,
    notice: null,

    hydrate: async () => {
      if (get().hydrated) return
      const [meta, run, options, summary] = await Promise.all([
        load<MetaState>('meta'),
        load<RunState>('run'),
        load<Options>('options'),
        load<RunSummary>('summary'),
      ])
      set({
        hydrated: true,
        meta: meta ?? initialMeta(),
        run: run ? upgradeRun(run) : null,
        options: { ...DEFAULT_OPTIONS, locale: detectLocale(), ...options },
        summary: summary ?? null,
      })
    },

    newRun: (faction, mode = 'classic') => {
      const seed = (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0
      commit({
        run: createRun({ seed, faction, mode }, ctxOf(get().meta)),
        lastCombat: null,
        notice: null,
      })
    },

    act: (fn) => {
      const { run, meta } = get()
      if (!run) return false
      const outcome = fn(run, ctxOf(meta))
      if (!outcome.ok) {
        sfx.play('error')
        set({ notice: errorText(get().options.locale, outcome.reason) })
        return false
      }
      commit({ run: outcome.state, notice: null })
      return true
    },

    buy: (index, dest) => {
      const plot = get().run?.shop[index]?.kind === 'plot'
      return heard(
        get().act((r, c) => buy(r, c, index, dest)),
        'buy',
        plot ? 'plot' : LANDING[dest.to],
      )
    },
    move: (uid, dest) =>
      heard(
        get().act((r, c) => move(r, c, uid, dest)),
        LANDING[dest.to],
      ),
    movePlot: (uid, origin, rotation) =>
      heard(
        get().act((r, c) => movePlot(r, c, uid, origin, rotation)),
        'plot',
      ),
    sell: (uid) =>
      heard(
        get().act((r, c) => sell(r, c, uid)),
        'sell',
      ),
    sellPlot: (uid) =>
      heard(
        get().act((r, c) => sellPlot(r, c, uid)),
        'sell',
      ),
    reroll: () => get().act((r, c) => reroll(r, c)),
    togglePin: (index) =>
      heard(
        get().act((r, c) => togglePin(r, c, index)),
        'pin',
      ),

    fight: () => {
      const { run, meta } = get()
      if (run?.phase !== 'shop') return
      const outcome = fight(run, ctxOf(meta), buildingById, { snapshotEveryTicks: 1 })
      const won = outcome.combat.winner === 'A'
      commit({
        run: outcome.state,
        notice: null,
        lastCombat: {
          result: outcome.combat,
          opponent: outcome.opponent,
          buildings: run.buildings,
          round: run.round,
          sealsGained: outcome.sealsGained,
          lifeLost: outcome.lifeLost,
          won,
          draw: outcome.combat.winner === 'draw',
        },
      })
    },

    dismissCombat: () => set({ lastCombat: null }),

    chooseRelic: (id) => {
      const done = get().act((r, c) => chooseRelic(r, c, id))
      if (id) heard(done, 'relic')
    },

    camp: (choice) => {
      heard(
        get().act((r, c) => camp(r, c, choice)),
        choice === 'seals' ? 'sell' : 'place',
      )
    },

    resolveEvent: (index, targetUid) => {
      if (!get().act((r, c) => resolveEvent(r, c, index, targetUid))) return false
      const result = get().run?.eventResult
      if (result) set({ notice: eventNotice(get().options.locale, result) })
      sfx.play(result?.lucky === false ? 'error' : result?.levelled.length ? 'merge' : 'buy')
      return true
    },

    abandon: () => {
      const { run } = get()
      if (!run) return
      commit({ run: abandon(run), lastCombat: null })
      get().finishRun()
    },

    finishRun: () => {
      const { run, meta } = get()
      if (run?.phase !== 'over') return
      const rewards = runRewards(run, meta, runCatalog)
      commit({
        meta: applyRewards(meta, run, rewards),
        run: null,
        summary: { run, rewards },
        lastCombat: null,
      })
    },

    meta_: (fn) => {
      const outcome = fn(get().meta)
      if (!outcome.ok) {
        sfx.play('error')
        set({ notice: errorText(get().options.locale, outcome.reason) })
        return false
      }
      commit({ meta: outcome.meta, notice: null })
      return true
    },
    buyFaction: (f) =>
      heard(
        get().meta_((m) => buyFaction(m, f)),
        'unlock',
      ),
    buyUnlock: (id) =>
      heard(
        get().meta_((m) => buyUnlock(m, buildingById(id))),
        'unlock',
      ),
    upgradeLevel: (id) =>
      heard(
        get().meta_((m) => upgradeLevel(m, id)),
        'merge',
      ),
    buyBonus: (id) =>
      heard(
        get().meta_((m) => buyBonus(m, id)),
        'merge',
      ),

    setOptions: (patch) => commit({ options: { ...get().options, ...patch } }),

    exportSave: () => {
      const { meta, run, options, summary } = get()
      return JSON.stringify({ kingsplot: 1, meta, run, options, summary }, null, 2)
    },

    importSave: (json) => {
      try {
        const data = JSON.parse(json) as Partial<GameState> & { kingsplot?: number }
        if (data.kingsplot !== 1 || !data.meta) throw new Error('format')
        commit({
          meta: data.meta,
          run: data.run ? upgradeRun(data.run) : null,
          options: { ...DEFAULT_OPTIONS, ...data.options },
          summary: data.summary ?? null,
          notice: null,
        })
        return true
      } catch {
        set({ notice: messagesFor(get().options.locale).errors.badSave })
        return false
      }
    },

    clearNotice: () => set({ notice: null }),
  }
})
