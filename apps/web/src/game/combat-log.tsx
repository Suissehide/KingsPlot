'use client'

import type { Side } from '@kingsplot/engine'
import { type CSSProperties, useEffect, useId, useState } from 'react'
import { useT } from '@/i18n'
import styles from './combat-log.module.css'
import type { LogLine } from './labels'

/**
 * Journal de combat flottant, posé sur la carte : la ligne la plus récente en haut, les
 * plus anciennes s'estompent. Repliable ; replié, il garde la dernière ligne visible.
 * `sideColors` donne la couleur des noms de chaque royaume.
 */
export function CombatLog({
  lines,
  sideColors,
  className,
}: {
  lines: readonly LogLine[]
  sideColors: Record<Side, string>
  className?: string
}) {
  const t = useT()
  const id = useId()
  const [open, setOpen] = useState(true)

  // Petit écran : replié au départ, pour laisser voir les domaines
  useEffect(() => {
    if (window.matchMedia('(max-width: 700px)').matches) setOpen(false)
  }, [])

  return (
    <section
      className={[styles.log, open ? styles.open : styles.closed, className]
        .filter(Boolean)
        .join(' ')}
      style={{ '--side-A': sideColors.A, '--side-B': sideColors.B } as CSSProperties}
      aria-label={t.combat.log}
    >
      <button
        type="button"
        className={styles.head}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        <span className={styles.title}>{t.combat.log}</span>
        <span className={styles.count}>{lines.length}</span>
        <span aria-hidden="true" className={styles.chevron} />
      </button>
      <ol id={id} className={styles.lines} aria-live="off">
        {lines.length === 0 && <li className={styles.empty}>{t.combat.logEmpty}</li>}
        {lines.map((line, i) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: journal en lecture seule, recalculé à chaque image
            key={lines.length - i}
            className={styles[line.tone]}
            data-actor={line.actor}
            style={
              line.status
                ? ({ '--status': `var(--kp-color-status-${line.status})` } as CSSProperties)
                : undefined
            }
          >
            {line.parts.map((part, j) => {
              const k = `${j}-${part.kind}`
              switch (part.kind) {
                case 'side':
                  return (
                    <b key={k} className={part.side === 'A' ? styles.sideA : styles.sideB}>
                      {part.text}
                    </b>
                  )
                case 'number':
                  return (
                    <strong key={k} className={styles.number}>
                      {part.text}
                    </strong>
                  )
                case 'status':
                  return (
                    <em
                      key={k}
                      className={styles.status}
                      style={
                        {
                          '--status': `var(--kp-color-status-${part.status})`,
                        } as CSSProperties
                      }
                    >
                      {part.text}
                    </em>
                  )
                case 'aside':
                  return (
                    <i key={k} className={styles.aside}>
                      {part.text}
                    </i>
                  )
                default:
                  return <span key={k}>{part.text}</span>
              }
            })}
          </li>
        ))}
      </ol>
    </section>
  )
}
