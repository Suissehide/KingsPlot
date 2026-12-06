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
import { Icon } from '@/ui/icon'
import { cx } from '@/ui/kit'
import { buildingById, RESOURCE_LABELS } from './catalog'
import styles from './city-stats.module.css'

const fmt = (v: number, digits = 1) =>
  v.toLocaleString('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: 0 })

const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(Math.abs(v))}`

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

  return (
    <section className={styles.panel} aria-label="Ta ville">
      <h2 className={styles.title}>
        <Icon name="crown" size={15} /> Ta ville
      </h2>
      <dl className={styles.tiles}>
        <div className={styles.tile} title="Points de vie du royaume au début du combat">
          <dt>
            <Icon name="heart" size={16} label="PV" />
          </dt>
          <dd>{summary.maxHp}</dd>
          <span>PV</span>
        </div>
        <div className={styles.tile} title="Armure donnée au début du combat">
          <dt>
            <Icon name="shield" size={16} label="Armure" />
          </dt>
          <dd>{summary.startArmor}</dd>
          <span>Armure</span>
        </div>
        <div
          className={cx(styles.tile, styles.wide)}
          title="Dégâts moyens par seconde, précision et critiques comprises, sans manque de ressources ni Armure adverse"
        >
          <dt>
            <Icon name="sword" size={16} label="Dégâts par seconde" />
          </dt>
          <dd>{fmt(summary.damagePerSecond)}</dd>
          <span>
            dégâts/s · {summary.attackers} attaquant{summary.attackers > 1 ? 's' : ''}
          </span>
        </div>
      </dl>
      <p className={styles.room}>
        <Icon name="plot" size={15} />
        <span>
          {run.buildings.length} bâtiment{run.buildings.length > 1 ? 's' : ''} · {used}/{room} cases
        </span>
      </p>
      <table className={styles.resources}>
        <caption>Ressources en combat</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className={styles.sr}>Ressource</span>
            </th>
            <th scope="col" title="Stock au début du combat">
              Départ
            </th>
            <th scope="col" title="Production moins consommation, par seconde">
              Bilan/s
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
                title={`${RESOURCE_LABELS[r]} : +${fmt(s.produced, 2)}/s produits, −${fmt(s.consumed, 2)}/s consommés`}
              >
                <th scope="row">
                  <span
                    className={styles.token}
                    style={{ background: `var(--kp-color-resource-${r})` }}
                  >
                    <Icon name={r} size={13} label={RESOURCE_LABELS[r]} />
                  </span>
                </th>
                <td>{fmt(s.start)}</td>
                <td className={cx(net < -1e-9 && styles.deficit, net > 1e-9 && styles.surplus)}>
                  {Math.abs(net) < 1e-9 ? '0' : signed(net)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}
