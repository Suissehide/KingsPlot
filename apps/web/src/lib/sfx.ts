import { CUES, type Cue, recipe, renderSound, SOUND_RATE } from './sounds'

export type { Cue }

export interface CueOptions {
  /** Placement stéréo de -1 (gauche) à 1 (droite). */
  pan?: number
  /** Force du coup, de 0 à 1 ; 0,5 = niveau normal du bruitage. */
  intensity?: number
}

/** Bruitages qui sonnent en même temps au plus, hors sons de premier plan (`lead`). */
const MAX_VOICES = 14

/**
 * Lecteur de bruitages. Les sons sont dessinés par `sounds.ts` : aucun fichier à charger. Le
 * contexte audio ne démarre qu'après un geste du joueur (règle des navigateurs) ; les prises
 * sont alors préparées une par une, sans bloquer l'affichage.
 */
class Sfx {
  private ctx?: AudioContext
  private out?: GainNode
  private volume = 0.7
  private readonly takes = new Map<string, AudioBuffer>()
  private readonly turn = new Map<Cue, number>()
  private readonly last = new Map<Cue, number>()
  private voices = 0
  private latest = Number.NEGATIVE_INFINITY

  /** Volume des effets (général × effets), 0 coupe le son. */
  setVolume(volume: number) {
    this.volume = Math.max(0, Math.min(1, volume))
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02)
  }

  /** À appeler sur un geste du joueur : crée ou réveille le contexte audio. */
  unlock() {
    const ctx = this.context()
    if (ctx && ctx.state !== 'running') void ctx.resume()
  }

  play(cue: Cue, { pan = 0, intensity = 0.5 }: CueOptions = {}) {
    // Avant le premier geste du joueur, rien ne sonne : inutile de créer le contexte
    const { ctx, out } = this
    if (this.volume <= 0 || !ctx || !out) return
    const { gap = 0, takes = 1, lead = false } = recipe(cue)
    const now = performance.now()
    if (now - (this.last.get(cue) ?? Number.NEGATIVE_INFINITY) < gap) return
    if (this.voices >= MAX_VOICES && !lead) return
    this.last.set(cue, now)
    this.latest = now

    const take = ((this.turn.get(cue) ?? -1) + 1) % takes
    this.turn.set(cue, take)

    const source = ctx.createBufferSource()
    source.buffer = this.take(ctx, cue, take)
    // Hauteur un peu différente à chaque fois, sauf pour les sons qui portent une mélodie
    if (takes > 1) source.playbackRate.value = 0.96 + 0.08 * Math.random()
    const gain = ctx.createGain()
    // Plus il y a de monde, plus chacun baisse d'un ton ; les sons de premier plan passent devant
    const crowd = lead ? 1 : 1 / (1 + 0.09 * this.voices)
    gain.gain.value = (0.65 + 0.7 * Math.max(0, Math.min(1, intensity))) * crowd
    const panner = ctx.createStereoPanner()
    panner.pan.value = Math.max(-1, Math.min(1, pan))
    source.connect(gain).connect(panner).connect(out)
    this.voices++
    source.onended = () => {
      this.voices--
      panner.disconnect()
    }
    source.start()
  }

  /**
   * Petit bruit d'un bouton pressé. Il attend que l'action du bouton ait eu lieu et se tait si
   * elle a déjà son propre bruitage (achat, étendard, épingle…).
   */
  tap() {
    window.setTimeout(() => {
      if (performance.now() - this.latest > 120) this.play('click')
    }, 0)
  }

  private take(ctx: AudioContext, cue: Cue, take: number): AudioBuffer {
    const key = `${cue}-${take}`
    const ready = this.takes.get(key)
    if (ready) return ready
    const data = renderSound(cue, take)
    const buffer = ctx.createBuffer(1, data.length, SOUND_RATE)
    buffer.getChannelData(0).set(data)
    this.takes.set(key, buffer)
    return buffer
  }

  private context(): AudioContext | undefined {
    if (this.ctx) return this.ctx
    if (typeof window === 'undefined' || !window.AudioContext) return undefined
    const ctx = new AudioContext({ latencyHint: 'interactive' })
    // Compresseur en sortie : une volée de coups ne sature pas
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -12
    limiter.knee.value = 8
    limiter.ratio.value = 5
    limiter.attack.value = 0.004
    limiter.release.value = 0.16
    const out = ctx.createGain()
    out.gain.value = this.volume
    out.connect(limiter).connect(ctx.destination)
    this.ctx = ctx
    this.out = out
    this.prepare(ctx)
    return ctx
  }

  /** Dessine toutes les prises d'avance, une par une, entre deux images. */
  private prepare(ctx: AudioContext) {
    const queue = CUES.flatMap((cue) =>
      Array.from({ length: recipe(cue).takes ?? 1 }, (_, take) => ({ cue, take })),
    )
    const next = () => {
      const job = queue.shift()
      if (!job) return
      this.take(ctx, job.cue, job.take)
      window.setTimeout(next, 12)
    }
    window.setTimeout(next, 200)
  }
}

/** Instance unique : tous les écrans partagent le même contexte audio. */
export const sfx = new Sfx()
