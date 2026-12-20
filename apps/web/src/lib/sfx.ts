/**
 * Bruitages synthétisés à la volée (Web Audio) : aucun fichier son à charger, en attendant des
 * enregistrements définitifs. Chaque bruitage est une petite recette d'oscillateurs et de bruit
 * filtré. Le contexte audio ne démarre qu'après un geste du joueur (règle des navigateurs).
 */

export type Cue =
  | 'hit'
  | 'crit'
  | 'magic'
  | 'miss'
  | 'heal'
  | 'armor'
  | 'burn'
  | 'stun'
  | 'steal'
  | 'skipped'
  | 'start'
  | 'ko'
  | 'victory'
  | 'defeat'
  | 'draw'

export interface CueOptions {
  /** Placement stéréo de -1 (gauche) à 1 (droite). */
  pan?: number
  /** Force du coup, de 0 à 1 : volume et grave. */
  intensity?: number
}

/** Écart minimal entre deux lectures d'un même bruitage, en ms (évite la bouillie en ×4). */
const MIN_GAP_MS: Partial<Record<Cue, number>> = {
  hit: 55,
  crit: 70,
  magic: 70,
  miss: 90,
  heal: 110,
  armor: 90,
  burn: 140,
  stun: 200,
  steal: 120,
  skipped: 160,
}
/** Bruitages qui sonnent en même temps au plus. */
const MAX_VOICES = 10

type Ctx = AudioContext

class Sfx {
  private ctx?: Ctx
  private out?: GainNode
  private noise?: AudioBuffer
  private volume = 0.7
  private readonly last = new Map<Cue, number>()
  private voices = 0

  /** Volume des effets (général × effets), 0 coupe le son. */
  setVolume(volume: number) {
    this.volume = Math.max(0, Math.min(1, volume))
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02)
  }

  /** À appeler sur un geste du joueur : crée ou réveille le contexte audio. */
  unlock() {
    const ctx = this.context()
    if (ctx && ctx.state === 'suspended') void ctx.resume()
  }

  play(cue: Cue, options: CueOptions = {}) {
    if (this.volume <= 0) return
    const ctx = this.context()
    if (ctx?.state !== 'running' || !this.out) return
    const nowMs = performance.now()
    const gap = MIN_GAP_MS[cue] ?? 0
    if (nowMs - (this.last.get(cue) ?? -Infinity) < gap) return
    if (this.voices >= MAX_VOICES && gap > 0) return
    this.last.set(cue, nowMs)

    const bus = ctx.createGain()
    const panner = ctx.createStereoPanner()
    panner.pan.value = Math.max(-1, Math.min(1, options.pan ?? 0))
    bus.connect(panner).connect(this.out)
    const v = new Voice(ctx, bus, this.noiseBuffer(ctx))
    const k = Math.max(0, Math.min(1, options.intensity ?? 0.5))
    const length = RECIPES[cue](v, k)

    this.voices++
    window.setTimeout(
      () => {
        this.voices--
        bus.disconnect()
        panner.disconnect()
      },
      (length + 0.2) * 1000,
    )
  }

  private context(): Ctx | undefined {
    if (this.ctx) return this.ctx
    if (typeof window === 'undefined') return undefined
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return undefined
    const ctx = new Ctor()
    // Compresseur en sortie : plusieurs coups en même temps ne saturent pas
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -14
    limiter.knee.value = 8
    limiter.ratio.value = 6
    limiter.attack.value = 0.003
    limiter.release.value = 0.15
    const out = ctx.createGain()
    out.gain.value = this.volume
    out.connect(limiter).connect(ctx.destination)
    this.ctx = ctx
    this.out = out
    return ctx
  }

  private noiseBuffer(ctx: Ctx): AudioBuffer {
    if (this.noise) return this.noise
    const length = ctx.sampleRate
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    // Bruit blanc pseudo-aléatoire fixe : le même grain à chaque partie
    let seed = 0x2545f491
    for (let i = 0; i < length; i++) {
      seed ^= seed << 13
      seed ^= seed >>> 17
      seed ^= seed << 5
      data[i] = ((seed >>> 0) / 0xffffffff) * 2 - 1
    }
    this.noise = buffer
    return buffer
  }
}

/** Outils de synthèse d'un bruitage, tous branchés sur le même bus. */
class Voice {
  readonly t0: number

  constructor(
    private readonly ctx: Ctx,
    private readonly bus: AudioNode,
    private readonly noiseBuffer: AudioBuffer,
  ) {
    this.t0 = ctx.currentTime + 0.005
  }

  /** Note d'oscillateur : glisse de `from` à `to` Hz, enveloppe attaque/déclin exponentiel. */
  tone(
    type: OscillatorType,
    from: number,
    to: number,
    {
      at = 0,
      dur,
      gain,
      attack = 0.004,
      filter,
    }: { at?: number; dur: number; gain: number; attack?: number; filter?: number },
  ) {
    const start = this.t0 + at
    const osc = this.ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(from, start)
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + dur)
    const amp = this.envelope(start, dur, gain, attack)
    if (filter) {
      const lp = this.ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = filter
      osc.connect(lp).connect(amp)
    } else osc.connect(amp)
    osc.start(start)
    osc.stop(start + dur + 0.05)
    return osc
  }

  /** Souffle de bruit filtré ; `sweepTo` fait glisser la fréquence du filtre. */
  noise(
    type: BiquadFilterType,
    freq: number,
    {
      at = 0,
      dur,
      gain,
      q = 1,
      attack = 0.002,
      sweepTo,
    }: { at?: number; dur: number; gain: number; q?: number; attack?: number; sweepTo?: number },
  ) {
    const start = this.t0 + at
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    src.loop = true
    const filter = this.ctx.createBiquadFilter()
    filter.type = type
    filter.Q.value = q
    filter.frequency.setValueAtTime(freq, start)
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, start + dur)
    src.connect(filter).connect(this.envelope(start, dur, gain, attack))
    // Départ décalé dans le tampon : deux souffles proches ne sonnent pas identiques
    src.start(start, (start * 7.31) % 0.8, dur + 0.05)
  }

  /** Vibrato sur la fréquence d'un oscillateur. */
  wobble(osc: OscillatorNode, rate: number, depth: number, at = 0, dur = 1) {
    const lfo = this.ctx.createOscillator()
    const amount = this.ctx.createGain()
    lfo.frequency.value = rate
    amount.gain.value = depth
    lfo.connect(amount).connect(osc.frequency)
    lfo.start(this.t0 + at)
    lfo.stop(this.t0 + at + dur + 0.05)
  }

  private envelope(start: number, dur: number, gain: number, attack: number) {
    const amp = this.ctx.createGain()
    amp.gain.setValueAtTime(0.0001, start)
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + attack)
    amp.gain.exponentialRampToValueAtTime(0.0001, start + dur)
    amp.connect(this.bus)
    return amp
  }
}

/** Recettes : chaque fonction joue le bruitage et rend sa durée en secondes. */
const RECIPES: Record<Cue, (v: Voice, k: number) => number> = {
  // Coup de bélier ou de lame : choc sourd + claquement
  hit: (v, k) => {
    v.tone('sine', 150 - 30 * k, 48, { dur: 0.14 + 0.06 * k, gain: 0.55 + 0.35 * k })
    v.noise('bandpass', 1500 - 500 * k, { dur: 0.07, gain: 0.35 + 0.25 * k, q: 0.9 })
    v.noise('lowpass', 500, { dur: 0.12, gain: 0.25 * k })
    return 0.2
  },
  // Critique : choc plus lourd et tintement de métal
  crit: (v, k) => {
    v.tone('sine', 140, 38, { dur: 0.3, gain: 0.95 })
    v.noise('bandpass', 1200, { dur: 0.1, gain: 0.6, q: 0.7 })
    v.noise('highpass', 3500, { dur: 0.16, gain: 0.25 })
    v.tone('triangle', 1318, 1290, { at: 0.01, dur: 0.45, gain: 0.16 + 0.08 * k })
    v.tone('triangle', 1975, 1960, { at: 0.01, dur: 0.32, gain: 0.1 })
    v.tone('sine', 3637, 3600, { at: 0.01, dur: 0.18, gain: 0.05 })
    return 0.5
  },
  // Coup magique : éclat qui monte, scintillement
  magic: (v, k) => {
    const osc = v.tone('sine', 520, 1250, { dur: 0.28, gain: 0.3 + 0.15 * k, attack: 0.01 })
    v.wobble(osc, 18, 40, 0, 0.28)
    v.tone('triangle', 1580, 2100, { at: 0.04, dur: 0.22, gain: 0.08 })
    v.noise('highpass', 5000, { dur: 0.2, gain: 0.08, attack: 0.03 })
    v.tone('sine', 120, 60, { dur: 0.12, gain: 0.35 * k })
    return 0.32
  },
  // Raté : la flèche siffle et passe
  miss: (v) => {
    v.noise('bandpass', 500, { dur: 0.2, gain: 0.22, q: 3, attack: 0.05, sweepTo: 2600 })
    return 0.22
  },
  // Soin : deux notes de clochette qui montent
  heal: (v) => {
    v.tone('sine', 784, 784, { dur: 0.35, gain: 0.16 })
    v.tone('sine', 1175, 1175, { at: 0.07, dur: 0.4, gain: 0.13 })
    v.tone('sine', 2350, 2350, { at: 0.07, dur: 0.2, gain: 0.03 })
    return 0.48
  },
  // Armure : tintement d'écu et coup mat
  armor: (v) => {
    v.tone('square', 2350, 2300, { dur: 0.09, gain: 0.05, filter: 5000 })
    v.tone('triangle', 1560, 1540, { dur: 0.16, gain: 0.12 })
    v.tone('sine', 240, 180, { dur: 0.08, gain: 0.25 })
    v.noise('highpass', 2500, { dur: 0.05, gain: 0.15 })
    return 0.2
  },
  // Brûlure : crépitements sur un souffle de flammes
  burn: (v) => {
    v.noise('lowpass', 900, { dur: 0.28, gain: 0.16, attack: 0.04 })
    for (const at of [0, 0.05, 0.11, 0.17]) {
      v.noise('highpass', 2200, { at, dur: 0.018, gain: 0.22 })
    }
    return 0.3
  },
  // Étourdissement : cloche fêlée qui oscille
  stun: (v) => {
    const osc = v.tone('triangle', 330, 290, { dur: 0.45, gain: 0.18, filter: 2000 })
    v.wobble(osc, 11, 35, 0, 0.45)
    v.tone('sine', 110, 80, { dur: 0.15, gain: 0.3 })
    return 0.48
  },
  // Vol : pièces qui tintent
  steal: (v) => {
    v.tone('triangle', 2093, 2093, { dur: 0.1, gain: 0.12 })
    v.tone('triangle', 2637, 2637, { at: 0.06, dur: 0.14, gain: 0.1 })
    v.noise('highpass', 6000, { at: 0.06, dur: 0.04, gain: 0.06 })
    return 0.22
  },
  // Tour sauté (ressource manquante) : petit bruit sourd et étouffé
  skipped: (v) => {
    v.tone('sine', 120, 85, { dur: 0.14, gain: 0.16 })
    v.noise('lowpass', 300, { dur: 0.08, gain: 0.1 })
    return 0.16
  },
  // Début du combat : cor de guerre, deux notes
  start: (v) => {
    for (const [f, at, dur] of [
      [196, 0, 0.42],
      [294, 0.36, 0.7],
    ] as const) {
      v.tone('sawtooth', f, f, { at, dur, gain: 0.22, attack: 0.06, filter: 1100 })
      v.tone('sawtooth', f * 1.004, f * 1.004, { at, dur, gain: 0.12, attack: 0.07, filter: 900 })
      v.tone('sine', f / 2, f / 2, { at, dur, gain: 0.15, attack: 0.06 })
    }
    v.tone('sine', 90, 45, { dur: 0.3, gain: 0.5 })
    return 1.1
  },
  // Coup de grâce : grondement d'effondrement
  ko: (v) => {
    v.tone('sine', 110, 28, { dur: 0.8, gain: 1 })
    v.noise('lowpass', 700, { dur: 0.7, gain: 0.55, sweepTo: 120 })
    v.noise('bandpass', 1400, { dur: 0.12, gain: 0.5, q: 0.8 })
    for (const at of [0.12, 0.22, 0.36]) v.noise('lowpass', 1800, { at, dur: 0.07, gain: 0.25 })
    return 0.85
  },
  // Victoire : fanfare montante, accord majeur tenu
  victory: (v) => {
    const notes: [number, number, number][] = [
      [262, 0, 0.16],
      [330, 0.14, 0.16],
      [392, 0.28, 0.16],
      [523, 0.42, 0.9],
    ]
    for (const [f, at, dur] of notes) {
      v.tone('sawtooth', f, f, { at, dur, gain: 0.16, attack: 0.02, filter: 2200 })
      v.tone('square', f * 2, f * 2, { at, dur: dur * 0.7, gain: 0.03, filter: 3000 })
    }
    for (const f of [330, 392]) {
      v.tone('sawtooth', f, f, { at: 0.42, dur: 0.9, gain: 0.08, attack: 0.04, filter: 1800 })
    }
    v.tone('sine', 131, 131, { at: 0.42, dur: 0.9, gain: 0.2 })
    return 1.35
  },
  // Défaite : cor qui descend, grave et voilé
  defeat: (v) => {
    const notes: [number, number, number][] = [
      [294, 0, 0.32],
      [262, 0.3, 0.32],
      [233, 0.6, 0.32],
      [196, 0.9, 1],
    ]
    for (const [f, at, dur] of notes) {
      v.tone('sawtooth', f, f, { at, dur, gain: 0.17, attack: 0.05, filter: 800 })
      v.tone('sine', f / 2, f / 2, { at, dur, gain: 0.14, attack: 0.05 })
    }
    v.tone('sine', 70, 40, { at: 0.9, dur: 0.6, gain: 0.4 })
    return 1.95
  },
  // Égalité : deux notes suspendues
  draw: (v) => {
    for (const [f, at] of [
      [294, 0],
      [392, 0.25],
    ] as const) {
      v.tone('sawtooth', f, f, { at, dur: 0.6, gain: 0.14, attack: 0.04, filter: 1200 })
    }
    return 0.9
  },
}

/** Instance unique : tous les écrans partagent le même contexte audio. */
export const sfx = new Sfx()
