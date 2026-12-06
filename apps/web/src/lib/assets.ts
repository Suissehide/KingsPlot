/**
 * Les modèles 3D (GLB) ne sont pas dans le dépôt : ils sont servis par le stockage S3 (MinIO),
 * dans le dossier `models/` du bucket. NEXT_PUBLIC_ASSETS_URL pointe sur la racine publique
 * du bucket, ex. `http://localhost:9000/kingsplot` en local (voir .env.example).
 */
const ASSETS_URL = (
  process.env.NEXT_PUBLIC_ASSETS_URL ?? 'http://localhost:9000/kingsplot'
).replace(/\/+$/, '')

/** URL publique du modèle 3D d'un bâtiment, d'après son slug (ex. `ballista-tower`). */
export function modelUrl(slug: string): string {
  return `${ASSETS_URL}/models/${encodeURIComponent(slug)}.glb`
}

/**
 * Slug d'un asset d'après le nom anglais (ASSETS.md) :
 * minuscules, accents et apostrophes retirés, tout autre caractère devient un tiret
 * (« Herald's Stand » → `heralds-stand`, « King's Standard » → `kings-standard`).
 */
export function assetSlug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** URL publique de l'icône d'une relique (`icons/relics/<slug>.png`, 512², détourée). */
export function relicIconUrl(slug: string): string {
  return `${ASSETS_URL}/icons/relics/${encodeURIComponent(slug)}.png`
}

/** URL publique de l'emblème peint d'une faction (`icons/factions/<faction>.png`, 512², détouré). */
export function factionEmblemUrl(faction: string): string {
  return `${ASSETS_URL}/icons/factions/${encodeURIComponent(faction)}.png`
}
