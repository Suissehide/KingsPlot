'use client'

import { type ReactNode, useState } from 'react'
import { relicIconUrl } from '@/lib/assets'

/**
 * Icône définitive d'une relique, servie par le bucket (`icons/relics/<slug>.png`). Tant
 * qu'elle manque ou ne charge pas, le provisoire (`fallback`) reste affiché.
 */
export function RelicArt({
  slug,
  size,
  label,
  fallback,
}: {
  slug: string
  size: number
  label: string
  fallback: ReactNode
}) {
  const [failed, setFailed] = useState(false)
  if (failed) return <>{fallback}</>
  return (
    // biome-ignore lint/performance/noImgElement: icône servie par le stockage S3, hors Next
    <img
      src={relicIconUrl(slug)}
      alt={label}
      width={size}
      height={size}
      draggable={false}
      style={{ objectFit: 'contain', pointerEvents: 'none' }}
      onError={() => setFailed(true)}
    />
  )
}
