import {
  buildingCells,
  computeKingdom,
  DEFAULT_RULES,
  EFFECTS,
  type KingdomSummary,
  kingdomHp,
  playerKingdom,
  plotCells,
  RESOURCES,
  type Resource,
  RUN_RULES,
  type RunContext,
  type RunState,
  summarizeKingdom,
} from '@kingsplot/engine'
import { useMemo } from 'react'
import { formatNumber, type Locale, useLocale, useT } from '@/i18n'
import { Icon } from '@/ui/icon'
import { cx } from '@/ui/kit'
import { buildingById } from './catalog'
import styles from './city-stats.module.css'

const signed = (v: number, locale: Locale) =>
  `${v > 0 ? '+' : v < 0 ? '−' : ''}${formatNumber(Math.abs(v), locale, 1)}`

/** Bilan de la ville tel que le combat la verra (parcelles, reliques et bonus compris). */
function cityView(run: RunState, ctx: RunContext) {
  const { placements, effects, plots } = playerKingdom(run, ctx)
  const rules = { ...DEFAULT_RULES, baseHp: kingdomHp(ctx.rules ?? RUN_RULES, run.round) }
  const setup = computeKingdom(placements, buildingById, EFFECTS, rules, effects, plots)
  const summary = summarizeKingdom(setup, rules)
  const used = run.buildings.reduce((n, b) => n + buildingCells(ctx, b).length, 0)
  return { summary, used, room: plotCells(run, ctx).size }
}

const EPSILON = 1e-6
const net = (s: KingdomSummary, r: Resource) => s.resources[r].produced - s.resources[r].consumed

/** Écarts entre la ville actuelle et la ville projetée (pièce en main lâchée sur la case visée). */
export interface CityDelta {
  hp: number
  armor: number
  dps: number
  resources: Record<Resource, number>
}

function deltaOf(now: KingdomSummary, then: KingdomSummary): CityDelta {
  return {
    hp: then.maxHp - now.maxHp,
    armor: then.startArmor - now.startArmor,
    dps: then.damagePerSecond - now.damagePerSecond,
    resources: Object.fromEntries(RESOURCES.map((r) => [r, net(then, r) - net(now, r)])) as Record<
      Resource,
      number
    >,
  }
}

/** Petit écart signé, vert s'il aide, rouge s'il coûte. */
function Delta({ value, digits = 1 }: { value: number; digits?: number }) {
  const locale = useLocale()
  if (Math.abs(value) < EPSILON) return null
  const shown = formatNumber(Math.abs(value), locale, digits)
  if (shown === formatNumber(0, locale, digits)) return null
  return (
    <em className={cx(styles.delta, value > 0 ? styles.up : styles.down)}>
      {value > 0 ? '+' : '−'}
      {shown}
    </em>
  )
}

/**
 * Ce que vaut la ville du joueur avant le combat (écran de construction) : PV, Armure de départ,
 * dégâts par seconde, place occupée et bilan de chaque ressource. Tout vient du moteur
 * (`computeKingdom`, `summarizeKingdom`) avec la même entrée que le combat. `projected` : la run
 * si l'on lâchait la pièce en main sur la case visée ; ses écarts s'affichent à côté des valeurs.
 */
export function CityStats({
  run,
  ctx,
  projected,
}: {
  run: RunState
  ctx: RunContext
  projected?: RunState | undefined
}) {
  const view = useMemo(() => cityView(run, ctx), [run, ctx])
  const then = useMemo(() => (projected ? cityView(projected, ctx) : undefined), [projected, ctx])
  const { summary, used, room } = view
  const delta = then ? deltaOf(summary, then.summary) : undefined
  const t = useT()
  const c = t.cityStats
  const locale = useLocale()
  const fmt = (v: number, digits = 1) => formatNumber(v, locale, digits)

  return (
    <section className={cx(styles.panel, delta && styles.projecting)} aria-label={c.title}>
      <h2 className={styles.title}>
        <Icon name="crown" size={15} /> {c.title}
      </h2>
      <dl className={styles.tiles}>
        <div className={styles.tile} title={c.hpHint}>
          <dt>
            <Icon name="heart" size={16} label={t.labels.hp} />
          </dt>
          <dd>
            {summary.maxHp}
            {delta && <Delta value={delta.hp} digits={0} />}
          </dd>
          <span>{t.labels.hp}</span>
        </div>
        <div className={styles.tile} title={c.armorHint}>
          <dt>
            <Icon name="shield" size={16} label={t.labels.armor} />
          </dt>
          <dd>
            {summary.startArmor}
            {delta && <Delta value={delta.armor} digits={0} />}
          </dd>
          <span>{t.labels.armor}</span>
        </div>
        <div className={cx(styles.tile, styles.wide)} title={c.dpsHint}>
          <dt>
            <Icon name="sword" size={16} label={c.dps} />
          </dt>
          <dd>
            {fmt(summary.damagePerSecond)}
            {delta && <Delta value={delta.dps} />}
          </dd>
          <span>{c.dpsUnit(summary.attackers)}</span>
        </div>
      </dl>
      {delta && (
        <p className={styles.projection} title={c.projectionHint}>
          {c.projection}
        </p>
      )}
      <p className={styles.room}>
        <Icon name="plot" size={15} />
        <span>{c.room(run.buildings.length, used, room)}</span>
      </p>
      <table className={styles.resources}>
        <caption>{c.resources}</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className={styles.sr}>{c.resource}</span>
            </th>
            <th scope="col" title={c.startHint}>
              {c.start}
            </th>
            <th scope="col" title={c.netHint}>
              {c.net}
            </th>
          </tr>
        </thead>
        <tbody>
          {RESOURCES.map((r) => {
            const s = summary.resources[r]
            const balance = net(summary, r)
            return (
              <tr
                key={r}
                title={c.resourceHint(
                  t.labels.resources[r],
                  fmt(s.produced, 2),
                  fmt(s.consumed, 2),
                )}
              >
                <th scope="row">
                  <span
                    className={styles.token}
                    style={{ background: `var(--kp-color-resource-${r})` }}
                  >
                    <Icon name={r} size={13} label={t.labels.resources[r]} />
                  </span>
                </th>
                <td>{fmt(s.start)}</td>
                <td
                  className={cx(
                    balance < -EPSILON && styles.deficit,
                    balance > EPSILON && styles.surplus,
                  )}
                >
                  {Math.abs(balance) < EPSILON ? '0' : signed(balance, locale)}
                  {delta && <Delta value={delta.resources[r]} digits={2} />}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

/**
 * Résumé en une ligne des écarts que produirait la pièce en main (sous le domaine, pendant le
 * glisser) : « +4,2 dégâts/s · +5 PV · Nourriture +0,3/s ».
 */
export function ProjectionLine({
  run,
  ctx,
  projected,
}: {
  run: RunState
  ctx: RunContext
  projected: RunState
}) {
  const t = useT()
  const locale = useLocale()
  const c = t.cityStats
  const delta = useMemo(
    () => deltaOf(cityView(run, ctx).summary, cityView(projected, ctx).summary),
    [run, projected, ctx],
  )
  const items: { key: string; value: number; digits: number; label: React.ReactNode }[] = [
    { key: 'dps', value: delta.dps, digits: 1, label: c.dpsShort },
    { key: 'hp', value: delta.hp, digits: 0, label: t.labels.hp },
    { key: 'armor', value: delta.armor, digits: 0, label: t.labels.armor },
    ...RESOURCES.map((r) => ({
      key: r,
      value: delta.resources[r],
      digits: 2,
      label: (
        <>
          <Icon name={r} size={12} label={t.labels.resources[r]} />
          /s
        </>
      ),
    })),
  ].filter(
    (i) => formatNumber(Math.abs(i.value), locale, i.digits) !== formatNumber(0, locale, i.digits),
  )
  return (
    <span className={styles.line} title={c.projectionHint}>
      {items.length === 0
        ? c.projectionNone
        : items.map((i) => (
            <span key={i.key} className={i.value > 0 ? styles.up : styles.down}>
              {i.value > 0 ? '+' : '−'}
              {formatNumber(Math.abs(i.value), locale, i.digits)} {i.label}
            </span>
          ))}
    </span>
  )
}
