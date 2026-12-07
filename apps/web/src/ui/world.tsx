import type { ReactNode } from 'react'
import { cx } from './kit'
import styles from './world.module.css'

/*
 * La carte du monde sous l'interface (DESIGN.md §1 « Le monde d'abord ») : sol en aplat,
 * bosquets semés aux bords, nuages dans les coins. Le semis est calculé à partir d'une graine
 * fixe : même rendu côté serveur et côté client, rien ne bouge d'un affichage à l'autre.
 */

export type WorldScene = 'meadow' | 'shop' | 'combat' | 'clearing' | 'dusk' | 'ruins'

/** Zone sans arbres, en fraction de la carte : x, y, largeur, hauteur. */
type Clear = readonly [number, number, number, number]

interface SceneDef {
  seed: number
  /** Densité des bosquets au bord (0 à 1) et au milieu. */
  edge: number
  inner: number
  clear: readonly Clear[]
  clouds: readonly { x: number; y: number; s: number; flip?: boolean }[]
}

const W = 1600
const H = 1000

const SCENES: Record<WorldScene, SceneDef> = {
  meadow: {
    seed: 7,
    edge: 0.95,
    inner: 0.28,
    clear: [
      [0.02, 0.08, 0.36, 0.84],
      [0.44, 0.22, 0.48, 0.58],
    ],
    clouds: [
      { x: 0.24, y: 0.02, s: 1 },
      { x: 0.92, y: 0.08, s: 1.2, flip: true },
      { x: 0.03, y: 0.9, s: 1.1 },
    ],
  },
  shop: {
    seed: 11,
    edge: 0.9,
    inner: 0.18,
    clear: [
      [0.0, 0.0, 1, 0.07],
      [0.08, 0.07, 0.84, 0.6],
      [0.0, 0.62, 1, 0.38],
    ],
    clouds: [],
  },
  combat: {
    seed: 23,
    edge: 0.95,
    inner: 0.35,
    clear: [
      [0.18, 0.1, 0.5, 0.86],
      [0.74, 0.04, 0.26, 0.92],
    ],
    clouds: [
      { x: 0.02, y: 0.02, s: 1.1 },
      { x: 0.66, y: 0.0, s: 1, flip: true },
    ],
  },
  clearing: {
    seed: 31,
    edge: 0.8,
    inner: 0.1,
    clear: [[0.04, 0.1, 0.92, 0.82]],
    clouds: [
      { x: -0.03, y: 0.5, s: 1 },
      { x: 0.97, y: 0.84, s: 1.1, flip: true },
    ],
  },
  /** Fin de run : grande clairière au centre pour le domaine, forêt serrée aux bords. */
  ruins: {
    seed: 53,
    edge: 0.95,
    inner: 0.12,
    clear: [[0.12, 0.08, 0.76, 0.84]],
    clouds: [],
  },
  dusk: {
    seed: 41,
    edge: 0.7,
    inner: 0.05,
    clear: [[0.06, 0.06, 0.88, 0.88]],
    clouds: [],
  },
}

/** Générateur pseudo-aléatoire à graine (mulberry32) : décor reproductible. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Tree {
  x: number
  y: number
  r: number
  tone: number
}

const cache = new Map<WorldScene, Tree[]>()

function trees(scene: WorldScene): Tree[] {
  const hit = cache.get(scene)
  if (hit) return hit
  const def = SCENES[scene]
  const rand = rng(def.seed)
  const step = 34
  const out: Tree[] = []
  for (let gy = -step; gy < H + step; gy += step) {
    for (let gx = -step; gx < W + step; gx += step) {
      const x = gx + (rand() - 0.5) * step * 0.9
      const y = gy + (rand() - 0.5) * step * 0.9
      const fx = x / W
      const fy = y / H
      const inClear = def.clear.some(
        ([cx0, cy0, cw, ch]) => fx > cx0 && fx < cx0 + cw && fy > cy0 && fy < cy0 + ch,
      )
      // Distance au bord le plus proche, en fraction : les bosquets s'épaississent vers l'extérieur
      const d = Math.min(fx, 1 - fx, fy * 1.4, (1 - fy) * 1.4)
      const edgeFactor = Math.max(0, 1 - d / 0.09)
      // Quelques bosquets isolés dans les clairières
      const cluster = Math.sin(fx * 13.1 + def.seed) * Math.cos(fy * 9.7 - def.seed) > 0.55
      let p = edgeFactor * def.edge + (cluster ? def.inner : def.inner * 0.15)
      if (inClear) p *= 0.04
      const roll = rand()
      const size = rand()
      const tone = rand()
      if (roll < p) out.push({ x, y, r: 11 + size * 9, tone })
    }
  }
  out.sort((a, b) => a.y - b.y)
  cache.set(scene, out)
  return out
}

const TREE_TONES = ['#42602A', '#4E6B2E', '#5C7A36', '#4A6630'] as const

function Cloud({ x, y, s, flip }: { x: number; y: number; s: number; flip?: boolean }) {
  const puffs: [number, number, number][] = [
    [0, 30, 34],
    [40, 10, 42],
    [88, 22, 36],
    [124, 38, 26],
    [56, 44, 30],
    [-30, 46, 22],
  ]
  const tx = x * W
  const ty = y * H
  return (
    <g transform={`translate(${tx} ${ty}) scale(${flip ? -s : s} ${s})`}>
      <g fill="rgba(40,30,10,.18)" transform="translate(10 16)">
        {puffs.map(([cx, cy, r]) => (
          <circle key={`s${cx}`} cx={cx} cy={cy} r={r} />
        ))}
      </g>
      <g fill="none" stroke="#3E2C1C" strokeWidth="5">
        {puffs.map(([cx, cy, r]) => (
          <circle key={`o${cx}`} cx={cx} cy={cy} r={r} />
        ))}
      </g>
      <g fill="var(--kp-color-world-cloud)">
        {puffs.map(([cx, cy, r]) => (
          <circle key={`f${cx}`} cx={cx} cy={cy} r={r} />
        ))}
      </g>
      <path
        d="M14 34c8-10 22-12 32-4M70 24c8-8 20-8 28 0"
        fill="none"
        stroke="rgba(62,44,28,.35)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </g>
  )
}

/** Fond de carte seul (sol, bosquets, nuages), en position absolue sous son parent. */
export function WorldBackdrop({ scene }: { scene: WorldScene }) {
  const def = SCENES[scene]
  return (
    <svg
      aria-hidden="true"
      className={styles.backdrop}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
    >
      <g>
        {trees(scene).map((t) => (
          <ellipse
            key={`sh${t.x.toFixed(1)}-${t.y.toFixed(1)}`}
            cx={t.x + t.r * 0.35}
            cy={t.y + t.r * 0.55}
            rx={t.r * 1.02}
            ry={t.r * 0.78}
            fill="rgba(40,30,10,.26)"
          />
        ))}
      </g>
      <g stroke="#2E421C" strokeWidth="1.5">
        {trees(scene).map((t) => (
          <circle
            key={`t${t.x.toFixed(1)}-${t.y.toFixed(1)}`}
            cx={t.x}
            cy={t.y}
            r={t.r}
            fill={TREE_TONES[Math.floor(t.tone * TREE_TONES.length)]}
          />
        ))}
      </g>
      <g fill="rgba(255,255,220,.12)">
        {trees(scene).map((t) => (
          <circle
            key={`h${t.x.toFixed(1)}-${t.y.toFixed(1)}`}
            cx={t.x - t.r * 0.3}
            cy={t.y - t.r * 0.32}
            r={t.r * 0.42}
          />
        ))}
      </g>
      {def.clouds.map((c) => (
        <Cloud key={`${c.x}-${c.y}`} {...c} />
      ))}
    </svg>
  )
}

/** Écran posé sur la carte du monde. */
export function World({
  scene = 'meadow',
  className,
  children,
  as: Tag = 'main',
}: {
  scene?: WorldScene
  className?: string
  children?: ReactNode
  as?: 'main' | 'div'
}) {
  return (
    <Tag className={cx(styles.world, styles[`scene_${scene}`], className)}>
      <WorldBackdrop scene={scene} />
      <div className={styles.content}>{children}</div>
    </Tag>
  )
}

/** La rivière entre les deux royaumes (écran de combat), d'un bord à l'autre. */
export function River({ className }: { className?: string }) {
  const bank = 'M-20 14C160 4 340 22 520 12S880 2 1060 14 1420 22 1620 10'
  const bank2 = 'M-20 50C180 60 360 42 540 52S900 62 1080 50 1440 42 1620 54'
  return (
    <svg
      aria-hidden="true"
      className={cx(styles.river, className)}
      viewBox="0 0 1600 64"
      preserveAspectRatio="none"
    >
      <path
        d={`${bank} L1620 54 C1440 42 1260 38 1080 50 C900 62 720 62 540 52 C360 42 180 60 -20 50 Z`}
        fill="var(--kp-color-world-river)"
      />
      <path d={bank} fill="none" stroke="var(--kp-color-world-river-edge)" strokeWidth="4" />
      <path d={bank2} fill="none" stroke="var(--kp-color-world-river-edge)" strokeWidth="4" />
      <path
        d="M80 30c30-6 60 6 90 0M420 36c30-6 60 6 90 0M760 28c30-6 60 6 90 0M1120 34c30-6 60 6 90 0M1440 30c30-6 60 6 90 0"
        fill="none"
        stroke="rgba(255,255,255,.55)"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  )
}
