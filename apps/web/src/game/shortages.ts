import { RESOURCES, type Resource } from '@kingsplot/engine'

const EPS = 1e-9

/** Au plus deux alertes de pénurie : la plus proche en premier. */
const MAX_SHORTAGES = 2

/**
 * Ressources dont le stock de départ s'épuise avant la limite de durée du combat, au débit
 * moyen (start / (consommé − produit)), la plus proche de la pénurie en premier. Estimation :
 * le moteur consomme à chaque frappe, l'instant réel peut différer d'une ou deux secondes.
 */
export function shortages(
  resources: Record<Resource, { start: number; produced: number; consumed: number }>,
  maxSeconds: number,
): { resource: Resource; seconds: number }[] {
  return RESOURCES.flatMap((resource) => {
    const { start, produced, consumed } = resources[resource]
    const drain = consumed - produced
    if (drain <= EPS) return []
    const seconds = Math.round(start / drain)
    return seconds < maxSeconds ? [{ resource, seconds }] : []
  })
    .sort((a, b) => a.seconds - b.seconds)
    .slice(0, MAX_SHORTAGES)
}
