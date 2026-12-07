'use client'

import type { CSSProperties } from 'react'
import { useT } from '@/i18n'
import { STATUS_ICONS } from '@/ui/components'
import { Icon, SpriteSymbol } from '@/ui/icon'
import { cx } from '@/ui/kit'
import styles from './event-choice.module.css'
import type { ChoiceTerms, TermIcon, TermLine } from './event-terms'

/**
 * Proposition d'un événement (docs/DESIGN.md §4.2) : une carte-radio. Le libellé, puis les
 * termes du marché en colonnes de registre : « Tu paies » (marge rouge), « Tu reçois » (marge
 * verte), « Tu risques » (marge d'encre) et, pour un tirage, la pièce coupée à la probabilité
 * avec ses deux issues.
 */
export function EventChoiceCard({
  name,
  terms,
  selected,
  blockedReason,
  onSelect,
}: {
  name: string
  terms: ChoiceTerms
  selected: boolean
  blockedReason: string | null
  onSelect: () => void
}) {
  const t = useT()
  const x = t.event.terms
  const blocked = blockedReason !== null
  const empty = terms.sections.length === 0 && !terms.gamble
  return (
    <label className={cx(styles.card, selected && styles.selected, blocked && styles.blocked)}>
      <input
        type="radio"
        name={name}
        className={styles.radio}
        checked={selected}
        disabled={blocked}
        onChange={onSelect}
      />
      <span className={styles.title}>
        <span>{terms.label}</span>
        <span aria-hidden="true" className={styles.mark}>
          {selected && <Icon name="check" size={16} />}
        </span>
      </span>
      {terms.sections.map((s) => (
        <span key={s.tone} className={cx(styles.section, styles[s.tone])}>
          <span className={styles.sectionLabel}>{s.label}</span>
          {s.lines.map((l) => (
            <Row key={l.text} line={l} />
          ))}
        </span>
      ))}
      {terms.gamble && (
        <span className={cx(styles.section, styles.risk, styles.gamble)}>
          <span className={styles.gambleHead}>
            <span
              aria-hidden="true"
              className={styles.coin}
              style={{ '--p': `${terms.gamble.p * 100}%` } as CSSProperties}
            />
            {terms.gamble.label}
          </span>
          <span className={cx(styles.branch, styles.gain)}>
            <span className={styles.sectionLabel}>{x.success}</span>
            {terms.gamble.success.map((l) => (
              <Row key={l.text} line={l} />
            ))}
          </span>
          <span className={cx(styles.branch, styles.cost)}>
            <span className={styles.sectionLabel}>{x.failure}</span>
            {terms.gamble.failure.map((l) => (
              <Row key={l.text} line={l} />
            ))}
          </span>
        </span>
      )}
      {empty && <span className={styles.nothing}>{x.nothing}</span>}
      {blocked && (
        <span className={styles.reason}>
          <Icon name="lock" size={15} />
          {blockedReason}
        </span>
      )}
    </label>
  )
}

function Row({ line }: { line: TermLine }) {
  return (
    <span className={styles.row}>
      <Glyph icon={line.icon} />
      <span className={styles.rowText}>
        <span className={styles.rowMain}>{line.text}</span>
        {line.detail && <span className={styles.rowDetail}>{line.detail}</span>}
        {line.when && <span className={styles.rowWhen}>{line.when}</span>}
      </span>
    </span>
  )
}

/** Jeton de 28 px : cire pour les Sceaux, cœur pour les vies, couleur de ressource ou de statut. */
function Glyph({ icon }: { icon: TermIcon }) {
  switch (icon.kind) {
    case 'life':
      return (
        <span aria-hidden="true" className={styles.glyphBare}>
          <SpriteSymbol id="c-heart" width={24} />
        </span>
      )
    case 'seal':
      return (
        <span aria-hidden="true" className={cx(styles.glyph, styles.glyphSeal)}>
          <Icon name="seal" size={16} />
        </span>
      )
    case 'resource':
      return (
        <span
          aria-hidden="true"
          className={styles.glyph}
          style={{ background: `var(--kp-color-resource-${icon.id})` }}
        >
          <Icon name={icon.id} size={16} />
        </span>
      )
    case 'status':
      return (
        <span
          aria-hidden="true"
          className={cx(styles.glyph, styles.glyphStatus)}
          style={{ background: `var(--kp-color-status-${icon.id})` }}
        >
          <Icon name={STATUS_ICONS[icon.id]} size={16} />
        </span>
      )
    case 'icon':
      return (
        <span aria-hidden="true" className={styles.glyph}>
          <Icon name={icon.name} size={16} />
        </span>
      )
  }
}
