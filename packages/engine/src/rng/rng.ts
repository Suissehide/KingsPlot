/**
 * RNG seedé mulberry32. Son état tient dans un entier 32 bits : il est sérialisable
 * et un combat se rejoue à l'identique à partir de la même seed.
 */
export class Rng {
  private state: number

  constructor(seed: number) {
    this.state = seed >>> 0
  }

  /** État courant, pour sérialiser ou cloner. */
  getState(): number {
    return this.state
  }

  /** Flottant uniforme dans [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0
    let t = this.state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  /** Entier uniforme dans [min, max] (bornes incluses). */
  int(min: number, max: number): number {
    const lo = Math.ceil(Math.min(min, max))
    const hi = Math.floor(Math.max(min, max))
    return lo + Math.floor(this.next() * (hi - lo + 1))
  }

  /** Vrai avec la probabilité `p` (bornée à [0, 1]). Ne consomme pas de tirage si p vaut 0 ou 1. */
  chance(p: number): boolean {
    if (p <= 0) return false
    if (p >= 1) return true
    return this.next() < p
  }
}
