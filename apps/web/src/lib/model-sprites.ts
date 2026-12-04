'use client'

import type { Object3D, WebGLRenderer } from 'three'
import { modelUrl } from './assets'

/*
 * Vignettes des modèles 3D (DESIGN.md §7) : chaque GLB est chargé une fois, rendu par un seul
 * moteur WebGL hors écran, puis servi comme image. On évite ainsi un contexte WebGL par
 * bâtiment (le navigateur en limite le nombre, surtout sur mobile) et l'interface garde ses
 * blocs DOM : une vignette se pose à l'emprise exacte, à la place du bloc provisoire.
 *
 * Un modèle absent (404, bucket illisible) donne `null` : l'appelant garde le provisoire.
 */

export type ModelView = 'board' | 'wagon'

export interface SpriteRequest {
  slug: string
  view: ModelView
  /** Emprise de la forme non tournée, en cases (vue `board`). */
  cols: number
  rows: number
  /** Quart de tour (0 à 3), sens horaire vu du dessus. */
  rotation?: number
}

/** Côté d'une case dans la vignette, en pixels (×2 pour les écrans denses). */
const CELL_PX = 128
const WAGON_W = 256
const WAGON_H = 208

const models = new Map<string, Promise<Object3D | null>>()
const sprites = new Map<string, Promise<string | null>>()

type Three = typeof import('three')
let threePromise: Promise<{ THREE: Three; renderer: WebGLRenderer }> | null = null

function engine() {
  threePromise ??= import('three').then((THREE) => {
    const canvas = document.createElement('canvas')
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    })
    renderer.setClearColor(0x000000, 0)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    return { THREE, renderer }
  })
  return threePromise
}

/** Le slug d'un bâtiment d'après son nom anglais : « Ballista Tower » → `ballista-tower`. */
export function buildingSlug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function loadModel(slug: string): Promise<Object3D | null> {
  let hit = models.get(slug)
  if (!hit) {
    hit = (async () => {
      try {
        const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
          import('three/examples/jsm/loaders/GLTFLoader.js'),
          import('three/examples/jsm/libs/meshopt_decoder.module.js'),
        ])
        const loader = new GLTFLoader()
        loader.setMeshoptDecoder(MeshoptDecoder)
        const gltf = await loader.loadAsync(modelUrl(slug))
        return gltf.scene
      } catch {
        return null
      }
    })()
    models.set(slug, hit)
  }
  return hit
}

/** Rendus en file : le moteur est partagé, une vignette à la fois. */
let queue: Promise<unknown> = Promise.resolve()

function render(req: SpriteRequest, model: Object3D): Promise<string | null> {
  const job = queue.then(async () => {
    const { THREE, renderer } = await engine()
    const scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight(0xfff4dc, 0x5a4a30, 2.2))
    const sun = new THREE.DirectionalLight(0xffffff, 2.4)
    sun.position.set(-3, 6, 4)
    scene.add(sun)

    // Pivot centré sur l'emprise, base posée sur y = 0 (ASSETS.md : façade vers +Z)
    const obj = model.clone(true)
    const box = new THREE.Box3().setFromObject(obj, true)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    obj.position.set(-center.x, -box.min.y, -center.z)
    const pivot = new THREE.Group()
    pivot.add(obj)

    let width: number
    let height: number
    let camera: InstanceType<Three['OrthographicCamera']>

    if (req.view === 'board') {
      // Le modèle remplit l'emprise de sa forme, puis tourne avec la pièce
      const s = Math.min(req.cols / Math.max(size.x, 1e-6), req.rows / Math.max(size.z, 1e-6))
      pivot.scale.setScalar(s)
      const q = (((req.rotation ?? 0) % 4) + 4) % 4
      pivot.rotation.y = -q * (Math.PI / 2)
      const cols = q % 2 ? req.rows : req.cols
      const rows = q % 2 ? req.cols : req.rows
      width = cols * CELL_PX
      height = rows * CELL_PX
      camera = new THREE.OrthographicCamera(-cols / 2, cols / 2, rows / 2, -rows / 2, 0.1, 100)
      camera.position.set(0, 50, 0)
      camera.up.set(0, 0, -1)
      camera.lookAt(0, 0, 0)
    } else {
      // Trois quarts face, cadré dans 128×104
      const s = 1 / Math.max(size.x, size.y, size.z, 1e-6)
      pivot.scale.setScalar(s)
      width = WAGON_W
      height = WAGON_H
      const aspect = width / height
      camera = new THREE.OrthographicCamera(-aspect / 2, aspect / 2, 0.5, -0.5, 0.1, 100)
      camera.position.set(1.6, 1.9, 3.2)
      camera.lookAt(0, (size.y * s) / 2, 0)
      // Cadrage : on projette la boîte et on resserre la caméra dessus
      scene.add(pivot)
      scene.updateMatrixWorld(true)
      camera.updateMatrixWorld(true)
      const b = new THREE.Box3().setFromObject(pivot, true)
      const pts = [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
        new THREE.Vector3(
          i & 1 ? b.max.x : b.min.x,
          i & 2 ? b.max.y : b.min.y,
          i & 4 ? b.max.z : b.min.z,
        ).applyMatrix4(camera.matrixWorldInverse),
      )
      const minX = Math.min(...pts.map((p) => p.x))
      const maxX = Math.max(...pts.map((p) => p.x))
      const minY = Math.min(...pts.map((p) => p.y))
      const maxY = Math.max(...pts.map((p) => p.y))
      const half = Math.max((maxX - minX) / 2 / aspect, (maxY - minY) / 2) * 1.06
      const cx = (minX + maxX) / 2
      const cy = (minY + maxY) / 2
      camera.left = cx - half * aspect
      camera.right = cx + half * aspect
      camera.top = cy + half
      camera.bottom = cy - half
    }

    scene.add(pivot)
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    renderer.render(scene, camera)
    const url = renderer.domElement.toDataURL('image/png')
    scene.clear()
    return url
  })
  queue = job.catch(() => null)
  return job.catch(() => null)
}

/** Vignette d'un modèle, ou `null` tant que le GLB manque. Résultat mis en cache. */
export function modelSprite(req: SpriteRequest): Promise<string | null> {
  const k = `${req.slug}|${req.view}|${req.cols}x${req.rows}|${req.rotation ?? 0}`
  let hit = sprites.get(k)
  if (!hit) {
    hit = loadModel(req.slug).then((m) => (m ? render(req, m) : null))
    sprites.set(k, hit)
  }
  return hit
}
