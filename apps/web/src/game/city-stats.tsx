import {
  buildingCells,
  computeKingdom,
  DEFAULT_RULES,
  EFFECTS,
  playerKingdom,
  plotCells,
  RESOURCES,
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

/**
 * Ce que vaut la ville du joueur avant le combat (écran de construction) : PV, Armure de départ,
 * dégâts par seconde, place occupée et bilan de chaque ressource. Tout vient du moteur
 * (`computeKingdom`, `summarizeKingdom`) avec la même entrée que le combat.
 */
export function CityStats({ run, ctx }: { run: RunState; ctx: RunContext }) {
  const view = useMemo(() => {
    const { placements, effects } = playerKingdom(run, ctx)
    const setup = computeKingdom(placements, buildingById, EFFECTS, DEFAULT_RULES, effects)
    const summary = summarizeKingdom(setup, DEFAULT_RULES)
    const used = run.buildings.reduce((n, b) => n + buildingCells(ctx, b).length, 0)
    return { summary, used, room: plotCells(run, ctx).size }
  }, [run, ctx])
  const { summary, used, room } = view
  const t = useT()
  const c = t.cityStats
  const locale = useLocale()
  const fmt = (v: number, digits = 1) => formatNumber(v, locale, digits)

  return (
    <section className={styles.panel} aria-label={c.title}>
      <h2 className={styles.title}>
        <Icon name="crown" size={15} /> {c.title}
      </h2>
      <dl className={styles.tiles}>
        <div className={styles.tile} title={c.hpHint}>
          <dt>
            <Icon name="heart" size={16} label={t.labels.hp} />
          </dt>
          <dd>{summary.maxHp}</dd>
          <span>{t.labels.hp}</span>
        </div>
        <div className={styles.tile} title={c.armorHint}>
          <dt>
            <Icon name="shield" size={16} label={t.labels.armor} />
          </dt>
          <dd>{summary.startArmor}</dd>
          <span>{t.labels.armor}</span>
        </div>
        <div className={cx(styles.tile, styles.wide)} title={c.dpsHint}>
          <dt>
            <Icon name="sword" size={16} label={c.dps} />
          </dt>
          <dd>{fmt(summary.damagePerSecond)}</dd>
          <span>{c.dpsUnit(summary.attackers)}</span>
        </div>
      </dl>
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
            const net = s.produced - s.consumed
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
                <td className={cx(net < -1e-9 && styles.deficit, net > 1e-9 && styles.surplus)}>
                  {Math.abs(net) < 1e-9 ? '0' : signed(net, locale)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}
