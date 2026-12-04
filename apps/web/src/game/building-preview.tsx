import type { Building } from '@kingsplot/data'
import { Icon, SpriteSymbol } from '@/ui/icon'
import { BuildingModel } from './building-model'
import styles from './building-preview.module.css'
import { ShapeLoad } from './caravan'
import { FACTION_LABELS, RESOURCE_LABELS, TRIGGER_LABELS } from './catalog'

const RARITY_LABELS = {
  common: 'Commun',
  rare: 'Rare',
  epic: 'Épique',
  legendary: 'Légendaire',
} as const

/**
 * Aperçu d'un bâtiment, version boutique (DESIGN.md §4.1) : en-tête de rareté, stats, précision
 * et critique, consommation, effet, prix. Les sections sans donnée ne sont pas affichées.
 * Pas encore : DPS (formule de la Légende non compilée), bonus de position, section combat.
 */
export function BuildingPreview({
  building: b,
  hint = 'Clic pour poser · R pour pivoter',
}: {
  building: Building
  /** Aide affichée au pied de l'aperçu ; vide pour la masquer. */
  hint?: string
}) {
  const fmt = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
  const damage =
    b.damageMin !== null && b.damageMax !== null ? `${b.damageMin}–${b.damageMax}` : undefined
  return (
    <article className={styles.preview} aria-label={`Aperçu : ${b.name}`}>
      <header
        className={styles.header}
        style={{ background: `var(--kp-color-rarity-${b.rarity}-frame)` }}
      >
        <span aria-hidden="true" className={styles.thumb}>
          <BuildingModel
            building={b}
            fallback={<ShapeLoad shape={b.shape} color={`var(--kp-color-faction-${b.faction})`} />}
          />
        </span>
        <div className={styles.titles}>
          <h3>{b.name}</h3>
          <p className={styles.tags}>
            <span className={styles.chip}>
              <span
                aria-hidden="true"
                className={styles.seal}
                style={{ background: `var(--kp-color-rarity-${b.rarity}-seal)` }}
              />
              {RARITY_LABELS[b.rarity]}
            </span>
            <span className={styles.chip}>{FACTION_LABELS[b.faction]}</span>
            <span
              className={styles.chip}
              style={{ background: `var(--kp-color-trigger-${kebab(b.trigger)})`, color: '#fff' }}
            >
              {TRIGGER_LABELS[b.trigger]}
            </span>
          </p>
        </div>
        <span className={styles.shape}>{b.shape}</span>
      </header>

      {(damage || b.cooldown !== null) && (
        <div className={styles.tiles}>
          {damage && (
            <div className={styles.tile} style={{ borderColor: 'var(--kp-color-stat-damage)' }}>
              <Icon name="sword" size={20} style={{ color: 'var(--kp-color-stat-damage)' }} />
              <strong>{damage}</strong>
              <small>Dégâts</small>
            </div>
          )}
          {b.cooldown !== null && (
            <div className={styles.tile} style={{ borderColor: 'var(--kp-color-stat-cooldown)' }}>
              <Icon name="clock" size={20} style={{ color: 'var(--kp-color-stat-cooldown)' }} />
              <strong>{fmt(b.cooldown)} s</strong>
              <small>Cooldown</small>
            </div>
          )}
        </div>
      )}

      {(b.accuracy !== null || b.critChance !== null) && (
        <p className={styles.line}>
          {b.accuracy !== null && (
            <span>
              <Icon name="aim" size={16} /> Précision {Math.round(b.accuracy * 100)} %
            </span>
          )}
          {b.critChance !== null && (
            <span>
              <Icon name="crit" size={16} /> Critique {Math.round(b.critChance * 100)} %
            </span>
          )}
        </p>
      )}

      {b.costs.length > 0 && (
        <section>
          <h4>Consommation de ressources</h4>
          {b.costs.map((c) => (
            <p key={c.resource} className={styles.line}>
              <span
                className={styles.token}
                style={{ background: `var(--kp-color-resource-${c.resource})` }}
              >
                <Icon name={c.resource} size={14} />
              </span>
              {c.amount} {RESOURCE_LABELS[c.resource]} par frappe
              {b.cooldown ? <small> · {fmt(c.amount / b.cooldown)}/s</small> : null}
            </p>
          ))}
        </section>
      )}

      {b.production.length > 0 && (
        <section>
          <h4>Production</h4>
          {b.production.map((p) => (
            <p key={p.resource} className={styles.line}>
              <span
                className={styles.token}
                style={{ background: `var(--kp-color-resource-${p.resource})` }}
              >
                <Icon name={p.resource} size={14} />
              </span>
              {fmt(p.perSecond)} {RESOURCE_LABELS[p.resource]} par seconde
            </p>
          ))}
        </section>
      )}

      {b.effectText && (
        <section>
          <h4>Effet</h4>
          <p className={styles.effect}>{b.effectText}</p>
        </section>
      )}

      <footer className={styles.footer}>
        <span className={styles.price}>
          <SpriteSymbol id="c-seal" width={18} label="Prix en Sceaux" />
          {b.price}
        </span>
        {hint && <span>{hint}</span>}
      </footer>
    </article>
  )
}

function kebab(id: string): string {
  return id.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
}
