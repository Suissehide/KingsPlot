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
import { useId, useMemo, useState } from 'react'
import { formatNumber, type Locale, useLocale, useT } from '@/i18n'
import { Icon } from '@/ui/icon'
import { cx } from '@/ui/kit'
import { buildingById } from './catalog'
import styles from './city-stats.module.css'
import { shortages } from './shortages'

const EPS = 1e-9

const signed = (v: number, locale: Locale) =>
  `${v > 0 ? '+' : v < 0 ? '−' : ''}${formatNumber(Math.abs(v), locale, 1)}`

/**
 * Registre du royaume (écran de construction) : PV, Armure de départ et dégâts par seconde
 * en trois colonnes, place occupée, puis le bilan de chaque ressource en lignes simples et
 * les pénuries prévisibles. Tout vient du moteur (`computeKingdom`, `summarizeKingdom`) avec
 * la même entrée que le combat.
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
  const dry = shortages(summary.resources, DEFAULT_RULES.maxDurationSeconds)
  // Portrait : le registre se replie sur ses trois chiffres, le détail s'ouvre à l'appui
  const [open, setOpen] = useState(false)
  const detailId = useId()

  return (
    <section className={cx(styles.ledger, open && styles.open)} aria-label={c.title}>
      <span aria-hidden="true" className={cx(styles.corner, styles.cornerTl)} />
      <span aria-hidden="true" className={cx(styles.corner, styles.cornerTr)} />
      <span aria-hidden="true" className={cx(styles.corner, styles.cornerBl)} />
      <span aria-hidden="true" className={cx(styles.corner, styles.cornerBr)} />
      <h2 className={styles.title}>
        <Icon name="crown" size={15} />
        <span>{c.title}</span>
        <span aria-hidden="true" className={styles.titleRule} />
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls={detailId}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? c.hideDetail : c.showDetail}
        </button>
      </h2>

      <dl className={styles.stats}>
        <div className={cx(styles.stat, styles.hp)} title={c.hpHint}>
          <dt>
            <Icon name="heart" size={17} />
            <span>{t.labels.hp}</span>
          </dt>
          <dd>{summary.maxHp}</dd>
        </div>
        <div className={cx(styles.stat, styles.armor)} title={c.armorHint}>
          <dt>
            <Icon name="shield" size={17} />
            <span>{t.labels.armor}</span>
          </dt>
          <dd>{summary.startArmor}</dd>
        </div>
        <div
          className={cx(styles.stat, styles.dps)}
          title={`${c.dpsHint} (${c.dpsUnit(summary.attackers)})`}
        >
          <dt>
            <Icon name="sword" size={17} />
            <span>{c.dpsShort}</span>
          </dt>
          <dd>{fmt(summary.damagePerSecond)}</dd>
        </div>
      </dl>

      <div id={detailId} className={styles.detail}>
        <p className={styles.room}>
          <Icon name="plot" size={14} />
          <span>{c.room(run.buildings.length, used, room)}</span>
        </p>

        <table className={styles.resources}>
          <caption className={styles.sr}>{c.resources}</caption>
          <thead>
            <tr>
              <th scope="col" colSpan={2} className={styles.headName}>
                {c.resources}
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
              const name = t.labels.resources[r]
              return (
                <tr key={r} title={c.resourceHint(name, fmt(s.produced, 2), fmt(s.consumed, 2))}>
                  <td className={styles.tokenCell}>
                    <span
                      className={styles.token}
                      style={{ background: `var(--kp-color-resource-${r})` }}
                    >
                      <Icon name={r} size={13} />
                    </span>
                  </td>
                  <th scope="row" className={styles.name}>
                    {name}
                  </th>
                  <td>{fmt(s.start)}</td>
                  <td
                    className={cx(
                      styles.net,
                      net < -EPS && styles.loss,
                      net > EPS && styles.gain,
                      Math.abs(net) <= EPS && styles.nil,
                    )}
                  >
                    {Math.abs(net) <= EPS ? '0' : signed(net, locale)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>

        {dry.length > 0 && (
          <ul className={styles.alerts} title={c.shortageHint}>
            {dry.map((d) => (
              <li key={d.resource}>
                <Icon name="warn" size={14} />
                <span>{c.shortage(t.labels.resources[d.resource], d.seconds)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
