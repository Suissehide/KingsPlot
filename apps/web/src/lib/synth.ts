/**
 * Petit atelier de synthèse, en calcul pur (ni Web Audio ni DOM) : chaque bruitage est dessiné
 * échantillon par échantillon dans un tampon. On peut donc le tester et mesurer son niveau hors
 * du navigateur, et le jouer ensuite ne coûte presque rien. Fréquences en Hz, durées en secondes.
 */

type Shape = 'sine' | 'triangle' | 'saw'
type FilterType = 'lowpass' | 'highpass' | 'bandpass'

interface Envelope {
  at?: number
  dur: number
  gain: number
  attack?: number
  /** Courbure du déclin : 1 = droit, plus grand = plus sec. */
  curve?: number
}

/** Partiel d'un corps qui résonne : rapport à la fondamentale, force, durée du déclin. */
export type Mode = readonly [ratio: number, gain: number, decay: number]

/** Corps résonants : rapports inharmoniques propres à chaque matière. */
export const BODIES = {
  /** Lame ou écu : partiels serrés et aigus, déclin moyen. */
  steel: [
    [1, 0.7, 0.22],
    [1.52, 1, 0.3],
    [2.31, 0.7, 0.2],
    [3.18, 0.5, 0.15],
    [4.67, 0.35, 0.1],
    [6.1, 0.2, 0.06],
  ],
  /** Enclume : une note claire qui tient. */
  anvil: [
    [1, 0.8, 0.5],
    [2.76, 1, 0.42],
    [5.4, 0.5, 0.2],
    [8.93, 0.22, 0.08],
  ],
  /** Cloche de chapelle : bourdon, tierce mineure, quinte. */
  bell: [
    [0.5, 0.5, 1.5],
    [1, 0.8, 1.1],
    [1.19, 0.45, 0.8],
    [1.5, 0.3, 0.6],
    [2, 0.55, 0.6],
    [2.74, 0.2, 0.3],
  ],
  /** Planche ou poutre : très court. */
  wood: [
    [1, 1, 0.07],
    [2.57, 0.6, 0.045],
    [4.2, 0.35, 0.03],
    [6.6, 0.2, 0.015],
  ],
  /** Pièce de monnaie : deux partiels proches qui battent. */
  coin: [
    [1, 1, 0.16],
    [1.04, 0.6, 0.13],
    [2.42, 0.45, 0.08],
    [3.9, 0.2, 0.04],
  ],
} as const satisfies Record<string, readonly Mode[]>

export class Track {
  readonly data: Float32Array
  private state: number

  constructor(
    readonly rate: number,
    seconds: number,
    seed: number,
  ) {
    this.data = new Float32Array(Math.ceil(seconds * rate))
    this.state = (Math.imul(seed + 1, 0x9e3779b1) ^ 0x2545f491) >>> 0 || 1
  }

  /** Nombre pseudo-aléatoire de 0 à 1 : une même graine redonne le même bruitage. */
  random(): number {
    let s = this.state
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    this.state = s >>> 0
    return this.state / 0x100000000
  }

  between(min: number, max: number): number {
    return min + (max - min) * this.random()
  }

  /** Ajoute `sample(i, t)` sous une enveloppe attaque puis déclin. */
  private lay({ at = 0, dur, gain, attack = 0.002, curve = 3 }: Envelope, sample: () => number) {
    const start = Math.floor(at * this.rate)
    const count = Math.floor(dur * this.rate)
    const rise = Math.max(1, attack * this.rate)
    for (let i = 0; i < count; i++) {
      // On avance toujours l'oscillateur, même hors du tampon, pour garder sa phase
      const value = sample()
      const index = start + i
      if (index >= this.data.length) break
      const up = Math.min(1, i / rise)
      const down = (1 - i / count) ** curve
      this.data[index] = (this.data[index] ?? 0) + value * gain * up * down
    }
  }

  /** Note qui glisse de `from` à `to`. */
  tone(
    from: number,
    to: number,
    {
      shape = 'sine',
      vibrato = 0,
      vibratoRate = 6,
      ...env
    }: Envelope & { shape?: Shape; vibrato?: number; vibratoRate?: number },
  ) {
    let phase = 0
    let i = 0
    let freq = from
    const glide = (to / from) ** (1 / (env.dur * this.rate))
    this.lay(env, () => {
      const t = i++ / this.rate
      const wobble = vibrato && vibrato * Math.sin(2 * Math.PI * vibratoRate * t)
      phase += (freq * (1 + wobble)) / this.rate
      freq *= glide
      const p = phase % 1
      if (shape === 'triangle') return 4 * Math.abs(p - 0.5) - 1
      if (shape === 'saw') return 2 * p - 1
      return Math.sin(2 * Math.PI * p)
    })
  }

  /** Souffle filtré ; `to` fait glisser le filtre. */
  noise(
    type: FilterType,
    freq: number,
    { to = freq, q = 0.8, ...env }: Envelope & { to?: number; q?: number },
  ) {
    const filter = new Filter(type, q, this.rate)
    let f = freq
    const glide = (to / freq) ** (1 / (env.dur * this.rate))
    this.lay(env, () => {
      f *= glide
      return filter.run(this.random() * 2 - 1, f)
    })
  }

  /** Corps frappé : tous ses partiels sonnent ensemble, chacun s'éteint à son rythme. */
  strike(
    body: readonly Mode[],
    freq: number,
    { at = 0, gain, decay = 1 }: { at?: number; gain: number; decay?: number },
  ) {
    for (const [ratio, level, time] of body) {
      if (freq * ratio > this.rate * 0.45) continue
      // Léger désaccord : deux coups sur la même matière ne sont jamais identiques
      const f = freq * ratio * this.between(0.992, 1.008)
      this.tone(f, f, { at, dur: time * decay * 3, gain: gain * level, attack: 0.0008, curve: 5 })
    }
  }

  /** Corde pincée (Karplus-Strong) : arc, baliste, luth. */
  pluck(
    freq: number,
    { at = 0, dur, gain, damp = 0.5 }: { at?: number; dur: number; gain: number; damp?: number },
  ) {
    const size = Math.max(2, Math.round(this.rate / freq))
    const line = Float32Array.from({ length: size }, () => this.random() * 2 - 1)
    let i = 0
    this.lay({ at, dur, gain, attack: 0.0005, curve: 1.5 }, () => {
      const a = line[i % size] ?? 0
      const b = line[(i + 1) % size] ?? 0
      line[i % size] = (a * (1 - damp) + b * damp) * 0.995
      i++
      return a
    })
  }

  /** Cuivre : les harmoniques s'ouvrent avec le souffle, deux instruments un peu désaccordés. */
  brass(
    freq: number,
    { at = 0, dur, gain, bright = 1 }: { at?: number; dur: number; gain: number; bright?: number },
  ) {
    const start = Math.floor(at * this.rate)
    const count = Math.floor(dur * this.rate)
    for (const detune of [0.997, 1.004]) {
      let phase = this.random()
      const open = new Float32Array(10)
      for (let i = 0; i < count && start + i < this.data.length; i++) {
        const t = i / this.rate
        const breath = Math.min(1, t / 0.07) * Math.min(1, (dur - t) / 0.12)
        const vibrato = 1 + 0.004 * Math.min(1, t / 0.3) * Math.sin(2 * Math.PI * 5.2 * t)
        phase += (freq * detune * vibrato) / this.rate
        if (i % 32 === 0) {
          for (let h = 1; h <= 9; h++) {
            open[h] = Math.exp((-(h - 1) * 0.55) / (bright * (0.35 + 0.65 * breath)))
          }
        }
        let value = 0
        for (let h = 1; h <= 9 && freq * h < this.rate * 0.4; h++) {
          value += (open[h] ?? 0) * Math.sin(2 * Math.PI * h * phase)
        }
        const index = start + i
        this.data[index] = (this.data[index] ?? 0) + value * breath * gain * 0.5
      }
    }
  }

  /** Réverbération d'une cour de château : quatre échos croisés, plus sourds à chaque passage. */
  room(wet: number, time = 0.5) {
    const lines = [0.0297, 0.0371, 0.0411, 0.0437].map((s) => ({
      buf: new Float32Array(Math.round(s * this.rate)),
      feed: 10 ** ((-3 * s) / time),
      head: 0,
      out: 0,
      low: 0,
    }))
    for (let i = 0; i < this.data.length; i++) {
      const dry = this.data[i] ?? 0
      let half = 0
      for (const l of lines) {
        l.out = l.buf[l.head] ?? 0
        half += l.out / 2
      }
      for (const l of lines) {
        l.low += (l.out - half - l.low) * 0.45
        l.buf[l.head] = dry + l.low * l.feed
        l.head = l.head + 1 === l.buf.length ? 0 : l.head + 1
      }
      this.data[i] = dry + half * wet
    }
  }

  /**
   * Met le bruitage au niveau voulu (dB, voir `loudness`), sans jamais dépasser la pleine
   * échelle, et l'éteint en douceur à la fin pour éviter un clic.
   */
  finish(level: number): Float32Array {
    const rumble = new Filter('highpass', 0.7, this.rate)
    for (let i = 0; i < this.data.length; i++) this.data[i] = rumble.run(this.data[i] ?? 0, 35)
    let gain = 10 ** ((level - loudness(this.data, this.rate)) / 20)
    let peak = 0
    for (const v of this.data) peak = Math.max(peak, Math.abs(v))
    // Pointe trop haute : on l'arrondit plutôt que de baisser tout le bruitage
    gain = Math.min(gain, 2 / Math.max(peak, 1e-6))
    const fade = Math.min(this.data.length, Math.floor(0.03 * this.rate))
    for (let i = 0; i < this.data.length; i++) {
      const tail = Math.min(1, (this.data.length - 1 - i) / fade)
      this.data[i] = Math.tanh((this.data[i] ?? 0) * gain) * 0.95 * tail
    }
    return this.data
  }
}

/** Filtre à variable d'état : reste stable quand sa fréquence glisse. */
class Filter {
  private a = 0
  private b = 0
  private freq = 0
  private g = 0

  constructor(
    private readonly type: FilterType,
    private readonly q: number,
    private readonly rate: number,
  ) {}

  run(input: number, freq: number): number {
    if (freq !== this.freq) {
      this.freq = freq
      this.g = Math.tan((Math.PI * Math.min(freq, this.rate * 0.45)) / this.rate)
    }
    const g = this.g
    const k = 1 / this.q
    const h = (input - this.b - (g + k) * this.a) / (1 + g * (g + k))
    const band = g * h + this.a
    const low = g * band + this.b
    this.a = g * h + band
    this.b = g * band + low
    return this.type === 'lowpass' ? low : this.type === 'highpass' ? h : band * k
  }
}

/**
 * Niveau perçu en dB : moyenne quadratique des 60 ms les plus fortes, sans les graves que les
 * haut-parleurs d'un portable ne rendent pas.
 */
export function loudness(data: Float32Array, rate: number): number {
  const filter = new Filter('highpass', 0.7, rate)
  const size = Math.floor(0.06 * rate)
  const squares = new Float32Array(data.length)
  let sum = 0
  let max = 0
  for (let i = 0; i < data.length; i++) {
    const v = filter.run(data[i] ?? 0, 180)
    squares[i] = v * v
    sum += v * v
    if (i >= size) sum -= squares[i - size] ?? 0
    max = Math.max(max, sum / size)
  }
  return 10 * Math.log10(max + 1e-12)
}
