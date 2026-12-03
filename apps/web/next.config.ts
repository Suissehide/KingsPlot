import path from 'node:path'
import type { NextConfig } from 'next'

// Le .env est à la racine du monorepo ; sans effet sur les variables déjà définies (build Docker)
try {
  process.loadEnvFile(path.join(__dirname, '../../.env'))
} catch {}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Image Docker légère : serveur Node autonome (voir deploy/web/Dockerfile)
  output: 'standalone',
  // Monorepo : trace les dépendances depuis la racine du dépôt
  outputFileTracingRoot: path.join(__dirname, '../../'),
  // Dev local sur http://kingsplot.localhost:3020 (comme les autres sites *.localhost)
  allowedDevOrigins: ['kingsplot.localhost'],
}

export default nextConfig
