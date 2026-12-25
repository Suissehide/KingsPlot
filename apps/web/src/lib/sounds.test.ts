import { describe, expect, it } from 'vitest'
import { CUES, recipe, renderSound, SOUND_RATE } from './sounds'
import { loudness } from './synth'

const peak = (data: Float32Array) => data.reduce((m, v) => Math.max(m, Math.abs(v)), 0)

describe('bruitages', () => {
  it.each(CUES)('%s : chaque prise est saine et à son niveau', (cue) => {
    const { takes = 1, level, seconds } = recipe(cue)
    for (let take = 0; take < takes; take++) {
      const data = renderSound(cue, take)
      expect(data.every(Number.isFinite)).toBe(true)
      expect(peak(data)).toBeLessThanOrEqual(0.95)
      expect(Math.abs(loudness(data, SOUND_RATE) - level)).toBeLessThan(3)
      // La fin s'éteint : pas de clic quand le tampon s'arrête
      const tail = data.subarray(Math.floor((seconds - 0.01) * SOUND_RATE))
      expect(peak(tail)).toBeLessThan(0.02)
    }
  })

  it('redonne le même son pour la même prise, et un autre pour la suivante', () => {
    expect(renderSound('bow', 1)).toEqual(renderSound('bow', 1))
    expect(renderSound('bow', 1)).not.toEqual(renderSound('bow', 2))
  })
})
