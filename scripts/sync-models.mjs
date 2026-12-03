// Envoie les modèles 3D optimisés (<slug>.glb) dans le dossier models/ du bucket S3 (MinIO).
//
//   pnpm models:sync                 → envoie les fichiers nouveaux ou modifiés
//   pnpm models:sync -- --dry-run    → affiche ce qui serait envoyé, sans rien envoyer
//
// Configuration : variables S3_* et MODELS_DIR du .env (voir .env.example), ou de l'environnement.
// Rien n'est jamais supprimé du bucket.
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'

try {
  process.loadEnvFile('.env')
} catch {}

const env = (name, fallback) => {
  const value = process.env[name] ?? fallback
  if (!value) {
    console.error(`Variable ${name} manquante (voir .env.example)`)
    process.exit(1)
  }
  return value
}

const dryRun = process.argv.includes('--dry-run')
const modelsDir = path.resolve(env('MODELS_DIR', './assets/models'))
const bucket = env('S3_BUCKET', 'kingsplot')
const s3 = new S3Client({
  endpoint: env('S3_ENDPOINT', 'http://localhost:9000'),
  region: process.env.S3_REGION ?? 'us-east-1',
  forcePathStyle: true,
  credentials: {
    accessKeyId: env('S3_ACCESS_KEY_ID'),
    secretAccessKey: env('S3_SECRET_ACCESS_KEY'),
  },
})

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*\.glb$/

async function remoteEtag(key) {
  try {
    const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }))
    return head.ETag?.replaceAll('"', '')
  } catch (error) {
    if (error?.$metadata?.httpStatusCode === 404) return undefined
    throw error
  }
}

let files
try {
  files = (await readdir(modelsDir)).filter((name) => name.endsWith('.glb')).sort()
} catch {
  console.error(`Dossier introuvable : ${modelsDir} (variable MODELS_DIR)`)
  process.exit(1)
}

const invalid = files.filter((name) => !SLUG.test(name))
if (invalid.length > 0) {
  console.error(`Noms invalides (attendu <slug>.glb en kebab-case) : ${invalid.join(', ')}`)
  process.exit(1)
}

let sent = 0
for (const name of files) {
  const key = `models/${name}`
  const body = await readFile(path.join(modelsDir, name))
  const md5 = createHash('md5').update(body).digest('hex')
  if ((await remoteEtag(key)) === md5) continue
  sent++
  const size = `${(body.length / 1024 / 1024).toFixed(2)} Mo`
  if (dryRun) {
    console.log(`[à envoyer] ${key} (${size})`)
    continue
  }
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: 'model/gltf-binary',
      // Les noms ne changent pas d'un envoi à l'autre : cache court, revalidé par ETag
      CacheControl: 'public, max-age=3600',
    }),
  )
  console.log(`[envoyé] ${key} (${size})`)
}

console.log(
  `${files.length} modèle(s) trouvé(s), ${sent} ${dryRun ? 'à envoyer' : 'envoyé(s)'}, ${files.length - sent} déjà à jour.`,
)
