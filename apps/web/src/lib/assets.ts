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
