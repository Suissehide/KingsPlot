'use client'

import type { Building } from '@kingsplot/data'
import { shapeCells } from '@kingsplot/engine'
import { type ReactNode, useEffect, useState } from 'react'
import { buildingSlug, type ModelView, modelSprite } from '@/lib/model-sprites'
import styles from './building-model.module.css'

/** Emprise de la forme non tournée, en cases. */
export function shapeSize(shape: Building['shape']): { cols: number; rows: number } {
  const cells = shapeCells(shape, 0)
  return {
    cols: Math.max(...cells.map((c) => c.x)) + 1,
    rows: Math.max(...cells.map((c) => c.y)) + 1,
  }
}

/** Vignette du modèle 3D d'un bâtiment, ou `null` tant que le GLB manque ou charge. */
export function useModelSprite(
  building: Building | undefined,
  view: ModelView,
  rotation = 0,
): string | null {
  const [url, setUrl] = useState<string | null>(null)
  const name = building?.name
  const shape = building?.shape
  useEffect(() => {
    setUrl(null)
    if (!name || !shape) return
    let live = true
    const { cols, rows } = shapeSize(shape)
    modelSprite({ slug: buildingSlug(name), view, cols, rows, rotation }).then((u) => {
      if (live) setUrl(u)
    })
    return () => {
      live = false
    }
  }, [name, shape, view, rotation])
  return url
}

/**
 * `<BuildingModel>` (DESIGN.md §7) : la vignette du modèle quand il existe, sinon le
 * remplaçant fourni (emprise en petites cases).
 */
export function BuildingModel({
  building,
  view = 'wagon',
  fallback,
  className,
}: {
  building: Building
  view?: ModelView
  fallback: ReactNode
  className?: string
}) {
  const url = useModelSprite(building, view)
  if (!url) return <>{fallback}</>
  return (
    // biome-ignore lint/performance/noImgElement: vignette rendue côté client (data URL)
    <img
      src={url}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={[styles.thumb, className ?? ''].join(' ')}
    />
  )
}
