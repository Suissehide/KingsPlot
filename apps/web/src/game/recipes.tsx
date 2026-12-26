'use client'

import { evolutions } from '@kingsplot/data'
import { type RunContext, type RunState, recipePairs } from '@kingsplot/engine'
import { useContent, useT } from '@/i18n'
import { useGame } from '@/state/store'
import { Icon } from '@/ui/icon'
import { cx } from '@/ui/kit'
import styles from './recipes.module.css'

/** Recettes d'un bâtiment, pour sa fiche ; en évidence, celles dont on possède l'autre moitié. */
export function useRecipes(id: string) {
  const run = useGame((s) => s.run)
  const own = new Set([...(run?.buildings ?? []), ...(run?.reserve ?? [])].map((b) => b.buildingId))
  return evolutions.flatMap(({ id: result, ingredients: [a, b] }) => {
    const partner = a === id ? b : b === id ? a : undefined
    return partner ? [{ result, partner, owned: own.has(partner) }] : []
  })
}

export function RecipeLines({ recipes }: { recipes: ReturnType<typeof useRecipes> }) {
  const t = useT().recipes
  const content = useContent()
  return (
    <ul className={styles.lines}>
      {recipes.map(({ result, partner, owned }) => (
        <li key={result} className={cx(owned && styles.owned)}>
          + {content.name(partner)}
          {owned && ` (${t.owned})`} = <b>{content.name(result)}</b>
        </li>
      ))}
    </ul>
  )
}

/**
 * Sous le domaine : ce qui vient d'évoluer, et les ingrédients qui se touchent. `run` peut être la
 * run projetée, pour annoncer la recette avant même de lâcher la pièce.
 */
export function RecipeNews({ run, ctx }: { run: RunState; ctx: RunContext }) {
  const t = useT().recipes
  const content = useContent()
  const made = run.evolved ?? []
  const pairs = recipePairs(run, ctx)
  return (
    <div className={styles.news} role="status">
      {made.map((id, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: deux fois la même recette est possible
        <p key={`${id}-${i}`} className={styles.made}>
          <Icon name="crown" size={15} /> {t.made(content.name(id))}
        </p>
      ))}
      {pairs.map((p) => (
        <p key={p.a.uid} className={cx(!p.spot && styles.blocked)}>
          {(p.spot ? t.ready : t.noRoom)(
            content.name(p.a.buildingId),
            content.name(p.b.buildingId),
            content.name(p.recipe),
          )}
        </p>
      ))}
    </div>
  )
}
