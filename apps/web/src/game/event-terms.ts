import {
  type CatalogEventChoice,
  cheapestBuilding,
  type EventCombatEffect,
  type EventEffect,
  type EventSimpleEffect,
  RUN_RULES,
  type RunContext,
  type RunState,
} from '@kingsplot/engine'
import type { Messages } from '@/i18n'

/**
 * Ce que fait une proposition d'événement, en clair : ses codes d'effet (onglet Événements)
 * rangés en « Tu paies », « Tu reçois » et « Tu risques », avec l'état de la run (réserve
 * pleine, bâtiment qui serait cédé). Pur : les textes arrivent par `messages`.
 */

export type TermIcon =
  | { kind: 'seal' }
  | { kind: 'life' }
  | { kind: 'resource'; id: 'food' | 'gold' | 'wood' | 'stone' }
  | { kind: 'status'; id: keyof Messages['labels']['statuses'] }
  | { kind: 'icon'; name: string }

export interface TermLine {
  icon: TermIcon
  text: string
  /** Précision : où arrive le cadeau, ce que fait le statut… */
  detail?: string
  /** Combien de combats l'effet dure. */
  when?: string
}

export type TermTone = 'cost' | 'gain' | 'risk'

export interface TermSection {
  tone: TermTone
  label: string
  lines: TermLine[]
}

/** Tirage au sort : sa probabilité et ses deux issues. */
export interface TermGamble {
  label: string
  p: number
  success: TermLine[]
  failure: TermLine[]
}

export interface ChoiceTerms {
  /** Libellé du choix, sans le coût entre parenthèses quand il est déjà listé. */
  label: string
  sections: TermSection[]
  gamble: TermGamble | null
}

interface Env {
  run: RunState
  ctx: RunContext
  t: Messages
  name: (id: string) => string
}

const GOOD_STATUSES = new Set(['morale', 'vigilance', 'fervor'])

const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`)

function combatLine(effect: EventCombatEffect, combats: number, env: Env): [TermTone, TermLine] {
  const { t } = env
  const x = t.event.terms
  const when = combats === 1 ? x.nextCombat : x.nextCombats(combats)
  switch (effect.kind) {
    case 'resource':
      return [
        effect.amount >= 0 ? 'gain' : 'cost',
        {
          icon: { kind: 'resource', id: effect.resource },
          text: x.resource(signed(effect.amount), t.labels.resources[effect.resource]),
          when,
        },
      ]
    case 'status':
      return [
        GOOD_STATUSES.has(effect.status) ? 'gain' : 'cost',
        {
          icon: { kind: 'status', id: effect.status },
          text: x.status(t.labels.statuses[effect.status], effect.amount),
          detail: t.labels.statusHints[effect.status],
          when,
        },
      ]
    case 'maxHp':
      return [
        effect.amount >= 0 ? 'gain' : 'cost',
        { icon: { kind: 'icon', name: 'heal' }, text: x.maxHp(signed(effect.amount)), when },
      ]
    case 'drain': {
      const [first] = effect.resources
      const names = effect.resources.map((r) => t.labels.resources[r]).join(t.labels.and)
      return [
        'cost',
        {
          icon: first ? { kind: 'resource', id: first } : { kind: 'icon', name: 'warn' },
          text: x.drain(names),
          detail: x.combatStart,
          when,
        },
      ]
    }
  }
}

/** Une ligne et son camp. `inGamble` : les montants gardent leur signe (+4, −3). */
function line(e: EventSimpleEffect, env: Env, inGamble = false): [TermTone, TermLine] {
  const { run, ctx, t } = env
  const x = t.event.terms
  switch (e.type) {
    case 'seals': {
      const sign = inGamble || e.amount > 0 ? (e.amount > 0 ? '+' : '−') : ''
      return [
        e.amount < 0 ? 'cost' : 'gain',
        { icon: { kind: 'seal' }, text: `${sign}${x.seals(Math.abs(e.amount))}` },
      ]
    }
    case 'lives': {
      const sign = inGamble || e.amount > 0 ? (e.amount > 0 ? '+' : '−') : ''
      return [
        e.amount < 0 ? 'cost' : 'gain',
        { icon: { kind: 'life' }, text: `${sign}${x.lives(Math.abs(e.amount))}` },
      ]
    }
    case 'building': {
      const full = run.reserve.length >= run.reserveSlots
      const detail = full ? x.toCaravan : x.toReserve
      if ('buildingId' in e) {
        return [
          'gain',
          { icon: { kind: 'icon', name: 'hammer' }, text: env.name(e.buildingId), detail },
        ]
      }
      return [
        'gain',
        {
          icon: { kind: 'icon', name: 'hammer' },
          text: x.building(x.buildingRarity[e.rarity]),
          detail,
        },
      ]
    }
    case 'plot':
      return [
        'gain',
        {
          icon: { kind: 'icon', name: 'plot' },
          text: x.plot(x.plotRarity[e.rarity]),
          detail: x.plotWhere,
        },
      ]
    case 'relic': {
      const n = ctx.rules?.relicChoices ?? RUN_RULES.relicChoices
      return ['gain', { icon: { kind: 'icon', name: 'relic' }, text: x.relic(n) }]
    }
    case 'levelUp':
      return [
        'gain',
        e.mode === 'choose'
          ? { icon: { kind: 'icon', name: 'plus' }, text: x.levelUpChoose }
          : { icon: { kind: 'icon', name: 'plus' }, text: x.levelUpRandom, detail: x.random },
      ]
    case 'modifier':
      return [
        'gain',
        { icon: { kind: 'icon', name: 'hammer' }, text: x.modifier, detail: x.random },
      ]
    case 'loseBuilding': {
      const lost = cheapestBuilding(run, ctx)
      return [
        'cost',
        lost
          ? {
              icon: { kind: 'icon', name: 'sell' },
              text: env.name(lost.buildingId),
              detail: x.loseBuilding,
            }
          : { icon: { kind: 'icon', name: 'sell' }, text: x.loseBuilding },
      ]
    }
    case 'combat':
      return combatLine(e.effect, e.combats, env)
    case 'reveal':
      return [
        'gain',
        { icon: { kind: 'icon', name: 'map' }, text: x.reveal, detail: x.revealDetail },
      ]
    case 'discount':
      return [
        'gain',
        {
          icon: { kind: 'seal' },
          text: x.discount(e.amount, x.discountFactions[e.faction]),
          detail: x.discountDetail,
        },
      ]
    case 'grove':
      return ['gain', { icon: { kind: 'icon', name: 'plot' }, text: x.grove(e.cells) }]
    case 'freeRerolls':
      return ['gain', { icon: { kind: 'icon', name: 'reroll' }, text: x.freeRerolls(e.count) }]
    case 'elite':
      return [
        'risk',
        { icon: { kind: 'icon', name: 'sword' }, text: x.elite, detail: x.eliteDetail },
      ]
  }
}

/** « Acheter une babiole (3 Sceaux) » → « Acheter une babiole » quand les 3 Sceaux sont listés. */
function cleanLabel(label: string, effects: readonly EventEffect[]): string {
  const cost = effects.find((e) => e.type === 'seals' && e.amount < 0)
  if (cost?.type !== 'seals') return label
  const match = /\s*\((\d+)\s+[^()]+\)\s*$/.exec(label)
  return match && Number(match[1]) === -cost.amount ? label.slice(0, match.index) : label
}

export function choiceTerms(choice: CatalogEventChoice, env: Env): ChoiceTerms {
  const x = env.t.event.terms
  const buckets: Record<TermTone, TermLine[]> = { cost: [], gain: [], risk: [] }
  let gamble: TermGamble | null = null
  for (const e of choice.effects) {
    if (e.type === 'chance') {
      gamble = {
        label: x.chance(e.p),
        p: e.p,
        success: e.success.map((s) => line(s, env, true)[1]),
        failure: e.failure.map((f) => line(f, env, true)[1]),
      }
      continue
    }
    const [tone, l] = line(e, env)
    buckets[tone].push(l)
  }
  const labels: Record<TermTone, string> = { cost: x.costs, gain: x.gains, risk: x.risks }
  const sections = (['cost', 'gain', 'risk'] as const)
    .filter((tone) => buckets[tone].length > 0)
    .map((tone) => ({ tone, label: labels[tone], lines: buckets[tone] }))
  return { label: cleanLabel(choice.label, choice.effects), sections, gamble }
}
