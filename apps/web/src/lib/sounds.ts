import { BODIES, Track } from './synth'

/**
 * Catalogue des bruitages. Chaque recette dessine un son dans une piste ; `level` est son niveau
 * perçu en dB, ce qui fixe la hiérarchie du mixage : interface discrète, coups au milieu,
 * critiques et fin de combat devant.
 */
interface Recipe {
  /** Durée du tampon, queue de réverbération comprise. */
  seconds: number
  level: number
  /** Prises différentes, tirées à tour de rôle (sons fréquents). */
  takes?: number
  /** Écart minimal entre deux lectures, en ms. */
  gap?: number
  /** Passe même quand trop de sons jouent déjà. */
  lead?: boolean
  draw: (t: Track) => void
}

/** Choc sourd commun aux coups : la part grave qu'on sent plus qu'on n'entend. */
function thud(t: Track, at: number, from: number, dur: number, gain: number) {
  t.tone(from * t.between(0.94, 1.06), from * 0.35, { at, dur, gain, curve: 2.5 })
}

/** Éboulis : cailloux qui retombent après un choc. */
function rubble(t: Track, at: number, count: number, span: number, gain: number) {
  for (let i = 0; i < count; i++) {
    const when = at + span * t.random() ** 1.6
    const fade = 1 - (when - at) / (span * 1.3)
    t.strike(BODIES.wood, t.between(260, 900), { at: when, gain: gain * fade, decay: 0.7 })
    t.noise('bandpass', t.between(700, 2600), { at: when, dur: 0.03, gain: gain * fade, q: 1.5 })
  }
}

/** Pièces qui tintent, l'une après l'autre. */
function coins(t: Track, count: number, step: number, gain: number, rising = true) {
  for (let i = 0; i < count; i++) {
    const pitch = 2300 * (1 + (rising ? i : count - 1 - i) * 0.11) * t.between(0.97, 1.03)
    t.strike(BODIES.coin, pitch, { at: i * step * t.between(0.85, 1.15), gain })
  }
}

/** Tambour de guerre. */
function drum(t: Track, at: number, gain: number) {
  t.tone(118, 62, { at, dur: 0.34, gain, curve: 2.5 })
  t.tone(236, 180, { at, dur: 0.1, gain: gain * 0.35 })
  t.noise('lowpass', 1400, { at, dur: 0.05, gain: gain * 0.6 })
}

export const SOUNDS = {
  // ── Armes ──────────────────────────────────────────────────
  // Arc : corde qui claque, sifflement bref, flèche qui se plante
  bow: {
    seconds: 0.5,
    level: -20,
    takes: 5,
    gap: 60,
    draw: (t) => {
      t.pluck(t.between(150, 185), { dur: 0.13, gain: 0.7, damp: 0.35 })
      t.noise('bandpass', 1800, { at: 0.012, dur: 0.09, gain: 0.35, q: 2, to: 4200, attack: 0.02 })
      t.strike(BODIES.wood, t.between(330, 430), { at: 0.095, gain: 0.9 })
      t.noise('lowpass', 900, { at: 0.095, dur: 0.05, gain: 0.6 })
      t.room(0.16, 0.35)
    },
  },
  // Arbalète et baliste : mécanisme, corde lourde, carreau dans le bois
  bolt: {
    seconds: 0.7,
    level: -18,
    takes: 3,
    gap: 80,
    draw: (t) => {
      t.strike(BODIES.wood, 620, { gain: 0.6 })
      t.pluck(t.between(78, 92), { at: 0.01, dur: 0.24, gain: 1, damp: 0.4 })
      t.noise('bandpass', 900, { at: 0.02, dur: 0.1, gain: 0.45, q: 1.6, to: 2600, attack: 0.02 })
      t.strike(BODIES.wood, t.between(190, 240), { at: 0.12, gain: 1.4, decay: 1.6 })
      thud(t, 0.12, 130, 0.16, 0.8)
      t.room(0.2, 0.45)
    },
  },
  // Épée : la lame fend l'air, puis l'acier sonne
  blade: {
    seconds: 0.65,
    level: -20,
    takes: 5,
    gap: 60,
    draw: (t) => {
      t.noise('bandpass', 2400, { dur: 0.08, gain: 0.35, q: 1.8, to: 5200, attack: 0.03 })
      const at = 0.05
      t.strike(BODIES.steel, t.between(980, 1350), { at, gain: 0.42 })
      t.noise('highpass', 3200, { at, dur: 0.035, gain: 0.5 })
      t.noise('bandpass', 800, { at, dur: 0.05, gain: 0.6 })
      thud(t, at, 150, 0.1, 0.5)
      t.room(0.18, 0.4)
    },
  },
  // Cavalerie : galop de trois sabots puis la lance
  charge: {
    seconds: 0.8,
    level: -18,
    takes: 3,
    gap: 120,
    draw: (t) => {
      for (const [at, k] of [
        [0, 0.55],
        [0.075, 0.7],
        [0.15, 0.9],
      ] as const) {
        t.strike(BODIES.wood, t.between(210, 270), { at, gain: k, decay: 1.2 })
        t.noise('lowpass', 500, { at, dur: 0.06, gain: k })
      }
      t.strike(BODIES.wood, 460, { at: 0.24, gain: 1.1 })
      t.strike(BODIES.steel, t.between(720, 860), { at: 0.24, gain: 0.35 })
      thud(t, 0.24, 140, 0.18, 1)
      t.room(0.2, 0.45)
    },
  },
  // Trébuchet et engins : la pierre arrive, s'écrase, l'éboulis suit
  boulder: {
    seconds: 1.1,
    level: -16,
    takes: 3,
    gap: 120,
    draw: (t) => {
      t.noise('bandpass', 700, { dur: 0.16, gain: 0.25, q: 2, to: 300, attack: 0.08, curve: 1 })
      const at = 0.12
      thud(t, at, 105, 0.4, 1.3)
      t.noise('lowpass', 1500, { at, dur: 0.22, gain: 1.1, to: 250 })
      t.noise('bandpass', 2200, { at, dur: 0.04, gain: 0.7 })
      rubble(t, at + 0.05, 11, 0.45, 0.4)
      t.room(0.25, 0.6)
    },
  },
  // Canon nain : détonation sèche et long roulement
  cannon: {
    seconds: 1.4,
    level: -14,
    takes: 2,
    gap: 150,
    draw: (t) => {
      t.noise('highpass', 1800, { dur: 0.03, gain: 1 })
      t.noise('lowpass', 3200, { dur: 0.35, gain: 1.4, to: 220 })
      thud(t, 0, 130, 0.55, 1.6)
      t.noise('lowpass', 380, { at: 0.08, dur: 0.9, gain: 0.7, attack: 0.06 })
      t.room(0.4, 0.9)
    },
  },
  // Magie : aspiration, éclat de cristal, poussière qui retombe
  arcane: {
    seconds: 0.95,
    level: -20,
    takes: 4,
    gap: 90,
    draw: (t) => {
      const root = t.between(0.96, 1.05) * 620
      t.tone(root * 0.6, root * 1.5, { dur: 0.12, gain: 0.35, attack: 0.06, curve: 1 })
      for (const [ratio, at] of [
        [1.5, 0.1],
        [2, 0.115],
        [2.99, 0.135],
        [4.02, 0.16],
      ] as const) {
        t.tone(root * ratio, root * ratio * 0.985, { at, dur: 0.38, gain: 0.3, vibrato: 0.006 })
      }
      t.noise('bandpass', 5200, { at: 0.1, dur: 0.3, gain: 0.3, q: 1.2, to: 2400 })
      thud(t, 0.1, 170, 0.14, 0.6)
      t.room(0.45, 0.8)
    },
  },
  // Nécropole : râle grave et souffle froid
  spectre: {
    seconds: 1,
    level: -20,
    takes: 4,
    gap: 100,
    draw: (t) => {
      const f = t.between(150, 180)
      t.tone(f, f * 0.62, {
        shape: 'saw',
        dur: 0.4,
        gain: 0.18,
        attack: 0.05,
        vibrato: 0.05,
        vibratoRate: 17,
      })
      t.tone(f * 2.1, f * 1.35, {
        dur: 0.42,
        gain: 0.3,
        attack: 0.05,
        vibrato: 0.04,
        vibratoRate: 9,
      })
      t.noise('bandpass', 1300, { dur: 0.45, gain: 0.7, q: 4, to: 480, attack: 0.05 })
      for (let i = 0; i < 3; i++) {
        t.strike(BODIES.wood, t.between(900, 1500), {
          at: 0.06 + i * t.between(0.03, 0.05),
          gain: 0.4,
        })
      }
      t.room(0.45, 0.8)
    },
  },
  // Sylvanien : le bois craque, la branche s'abat
  trunk: {
    seconds: 0.9,
    level: -17,
    takes: 2,
    gap: 120,
    draw: (t) => {
      for (let i = 0; i < 7; i++) {
        t.strike(BODIES.wood, t.between(500, 1100), {
          at: i * 0.017 * t.between(0.6, 1.4),
          gain: 0.4,
        })
      }
      thud(t, 0.13, 95, 0.32, 1.3)
      t.strike(BODIES.wood, 170, { at: 0.13, gain: 1.5, decay: 2 })
      t.noise('highpass', 3000, { at: 0.14, dur: 0.35, gain: 0.2, attack: 0.04 })
      t.room(0.22, 0.5)
    },
  },

  // ── Effets de combat ───────────────────────────────────────
  // Critique : accent posé par-dessus l'arme, grave et brillant
  crit: {
    seconds: 1.1,
    level: -14,
    takes: 3,
    gap: 110,
    lead: true,
    draw: (t) => {
      thud(t, 0, 125, 0.4, 1.5)
      t.noise('lowpass', 2800, { dur: 0.12, gain: 0.9, to: 500 })
      t.strike(BODIES.anvil, t.between(560, 610), { at: 0.008, gain: 0.5 })
      t.strike(BODIES.steel, 1900, { at: 0.008, gain: 0.25 })
      t.room(0.32, 0.7)
    },
  },
  miss: {
    seconds: 0.35,
    level: -29,
    takes: 3,
    gap: 120,
    draw: (t) => {
      const f = t.between(900, 1200)
      t.noise('bandpass', f, { dur: 0.22, gain: 1, q: 3, to: f * 2.2, attack: 0.08, curve: 1.6 })
    },
  },
  // Armure : l'écu encaisse
  armor: {
    seconds: 0.6,
    level: -23,
    takes: 3,
    gap: 120,
    draw: (t) => {
      t.strike(BODIES.steel, t.between(520, 610), { gain: 0.6, decay: 0.8 })
      t.strike(BODIES.wood, 230, { gain: 0.9, decay: 1.3 })
      t.noise('bandpass', 1500, { dur: 0.03, gain: 0.5 })
      t.room(0.2, 0.4)
    },
  },
  // Soin : petite cloche claire, sur une gamme qui ne sonne jamais faux
  heal: {
    seconds: 1.4,
    level: -25,
    takes: 4,
    gap: 170,
    draw: (t) => {
      const scale = [587, 659, 784, 880]
      const f = scale[Math.floor(t.random() * scale.length)] ?? 587
      t.strike(BODIES.bell, f, { gain: 0.4, decay: 0.55 })
      t.strike(BODIES.bell, f * 1.5, { at: 0.09, gain: 0.3, decay: 0.5 })
      t.room(0.4, 0.9)
    },
  },
  // Ferveur, moral, vigilance : roulement de tambour discret
  rally: {
    seconds: 0.6,
    level: -27,
    takes: 2,
    gap: 350,
    draw: (t) => {
      drum(t, 0, 0.6)
      drum(t, 0.11, 0.9)
      t.room(0.25, 0.5)
    },
  },
  burn: {
    seconds: 0.6,
    level: -27,
    takes: 4,
    gap: 220,
    draw: (t) => {
      t.noise('bandpass', 420, { dur: 0.5, gain: 0.8, attack: 0.09, to: 900, curve: 1.5 })
      for (let i = 0; i < 9; i++) {
        const at = 0.42 * t.random()
        t.noise('highpass', t.between(1800, 4200), { at, dur: 0.012, gain: t.between(0.4, 1) })
      }
    },
  },
  // Peste : bulles qui crèvent
  plague: {
    seconds: 0.6,
    level: -27,
    takes: 3,
    gap: 220,
    draw: (t) => {
      for (let i = 0; i < 6; i++) {
        const f = t.between(180, 420)
        t.tone(f, f * 2.1, {
          at: 0.36 * t.random(),
          dur: 0.07,
          gain: 0.6,
          attack: 0.012,
          curve: 1.5,
        })
      }
      t.noise('lowpass', 600, { dur: 0.4, gain: 0.25, attack: 0.08 })
      t.room(0.2, 0.4)
    },
  },
  smoke: {
    seconds: 0.7,
    level: -29,
    takes: 2,
    gap: 260,
    draw: (t) => {
      t.noise('lowpass', 1600, { dur: 0.6, gain: 1, attack: 0.12, to: 350, curve: 1.6 })
    },
  },
  // Étourdi : cloche fêlée qui chancelle
  stun: {
    seconds: 1,
    level: -20,
    gap: 300,
    draw: (t) => {
      thud(t, 0, 160, 0.14, 0.8)
      for (const f of [466, 494, 1175]) {
        t.tone(f, f * 0.94, { dur: 0.7, gain: 0.3, vibrato: 0.018, vibratoRate: 9 })
      }
      t.room(0.3, 0.6)
    },
  },
  steal: {
    seconds: 0.45,
    level: -26,
    takes: 2,
    gap: 200,
    draw: (t) => {
      t.noise('bandpass', 1500, { dur: 0.09, gain: 0.4, q: 2, to: 3200, attack: 0.04 })
      t.strike(BODIES.coin, 2600, { at: 0.07, gain: 0.5 })
      t.strike(BODIES.coin, 2250, { at: 0.13, gain: 0.4 })
    },
  },
  // Ressource manquante : verrou qui bute
  skipped: {
    seconds: 0.25,
    level: -30,
    takes: 2,
    gap: 350,
    draw: (t) => {
      t.strike(BODIES.wood, 200, { gain: 0.8 })
      t.strike(BODIES.wood, 165, { at: 0.07, gain: 0.7 })
    },
  },
  // Embrasement : le feu prend dans les deux royaumes, tambours d'alarme
  blaze: {
    seconds: 2.2,
    level: -17,
    gap: 5000,
    lead: true,
    draw: (t) => {
      t.noise('lowpass', 300, { dur: 1.6, gain: 1.3, attack: 0.5, to: 1700, curve: 1.3 })
      for (const at of [0, 0.24, 0.48, 0.6]) drum(t, at, 1)
      t.brass(147, { at: 0.6, dur: 0.95, gain: 0.32, bright: 0.9 })
      t.brass(156, { at: 0.6, dur: 0.95, gain: 0.22, bright: 0.9 })
      t.room(0.3, 0.9)
    },
  },
  // Ton royaume vacille : deux battements de cœur
  danger: {
    seconds: 0.9,
    level: -20,
    gap: 4000,
    lead: true,
    draw: (t) => {
      for (const [at, k] of [
        [0, 1],
        [0.2, 0.75],
      ] as const) {
        t.tone(105, 58, { at, dur: 0.24, gain: k, attack: 0.012, curve: 2 })
        t.tone(210, 150, { at, dur: 0.16, gain: k * 0.45, attack: 0.012 })
      }
      t.room(0.15, 0.4)
    },
  },
  // Début du combat : tambours puis cor, quinte montante
  start: {
    seconds: 2.2,
    level: -17,
    lead: true,
    draw: (t) => {
      drum(t, 0, 0.9)
      drum(t, 0.18, 0.6)
      drum(t, 0.36, 1.1)
      t.brass(147, { at: 0.02, dur: 0.36, gain: 0.34 })
      t.brass(220, { at: 0.36, dur: 1, gain: 0.4, bright: 1.2 })
      t.brass(147, { at: 0.36, dur: 1, gain: 0.2 })
      t.room(0.32, 1)
    },
  },
  // Coup de grâce : la muraille s'effondre
  ko: {
    seconds: 2,
    level: -12,
    lead: true,
    draw: (t) => {
      t.noise('bandpass', 1900, { dur: 0.05, gain: 1 })
      thud(t, 0, 110, 0.9, 1.8)
      t.noise('lowpass', 2200, { dur: 0.8, gain: 1.3, to: 160 })
      rubble(t, 0.08, 26, 1.1, 0.5)
      t.room(0.35, 1)
    },
  },
  // Victoire : fanfare à trois voix, accord majeur tenu
  victory: {
    seconds: 3,
    level: -15,
    lead: true,
    draw: (t) => {
      for (const [f, at, dur] of [
        [294, 0, 0.16],
        [294, 0.17, 0.09],
        [294, 0.27, 0.09],
        [370, 0.38, 0.2],
        [440, 0.6, 0.2],
        [587, 0.82, 1.2],
      ] as const) {
        t.brass(f, { at, dur, gain: 0.36, bright: 1.3 })
      }
      for (const f of [147, 294, 370, 440]) t.brass(f, { at: 0.82, dur: 1.2, gain: 0.17 })
      for (const at of [0, 0.38, 0.82]) drum(t, at, 0.8)
      t.room(0.35, 1.2)
    },
  },
  // Défaite : cor seul qui descend en mineur, glas
  defeat: {
    seconds: 3.4,
    level: -18,
    lead: true,
    draw: (t) => {
      for (const [f, at, dur] of [
        [294, 0, 0.42],
        [262, 0.44, 0.42],
        [233, 0.88, 0.42],
        [220, 1.32, 1.2],
      ] as const) {
        t.brass(f, { at, dur, gain: 0.32, bright: 0.7 })
      }
      t.brass(147, { at: 1.32, dur: 1.2, gain: 0.22, bright: 0.6 })
      t.strike(BODIES.bell, 220, { at: 1.32, gain: 0.45, decay: 1.2 })
      t.room(0.4, 1.3)
    },
  },
  draw: {
    seconds: 2,
    level: -18,
    lead: true,
    draw: (t) => {
      t.brass(294, { dur: 0.4, gain: 0.32, bright: 0.9 })
      t.brass(330, { at: 0.42, dur: 0.9, gain: 0.3, bright: 0.9 })
      t.brass(220, { at: 0.42, dur: 0.9, gain: 0.2, bright: 0.9 })
      t.room(0.35, 1)
    },
  },

  // ── Interface et construction ──────────────────────────────
  // Bouton : petit coup de sceau sur le bois
  click: {
    seconds: 0.12,
    level: -31,
    takes: 3,
    gap: 40,
    draw: (t) => {
      t.strike(BODIES.wood, t.between(520, 580), { gain: 0.8 })
      t.noise('lowpass', 1800, { dur: 0.012, gain: 0.4 })
    },
  },
  // Prendre une pièce : le bois glisse et se soulève
  pick: {
    seconds: 0.18,
    level: -29,
    takes: 3,
    gap: 60,
    draw: (t) => {
      t.strike(BODIES.wood, t.between(360, 400), { gain: 0.6 })
      t.noise('bandpass', 900, { dur: 0.07, gain: 0.35, to: 1900, attack: 0.02 })
      t.strike(BODIES.wood, 640, { at: 0.055, gain: 0.45 })
    },
  },
  rotate: {
    seconds: 0.15,
    level: -31,
    takes: 2,
    gap: 50,
    draw: (t) => {
      t.strike(BODIES.wood, 700, { gain: 0.5 })
      t.strike(BODIES.wood, 860, { at: 0.04, gain: 0.5 })
    },
  },
  // Poser un bâtiment : la pierre s'assoit, un peu de poussière
  place: {
    seconds: 0.5,
    level: -22,
    takes: 3,
    gap: 60,
    draw: (t) => {
      thud(t, 0, 135, 0.18, 1)
      t.strike(BODIES.wood, t.between(210, 250), { gain: 1.1, decay: 1.4 })
      t.noise('lowpass', 1300, { dur: 0.09, gain: 0.6, to: 400 })
      rubble(t, 0.05, 3, 0.1, 0.15)
      t.room(0.14, 0.3)
    },
  },
  // Poser une parcelle : motte de terre
  plot: {
    seconds: 0.4,
    level: -23,
    takes: 3,
    gap: 60,
    draw: (t) => {
      thud(t, 0, 115, 0.16, 0.9)
      t.noise('lowpass', 750, { dur: 0.16, gain: 1, to: 260 })
      t.noise('bandpass', 2600, { at: 0.02, dur: 0.14, gain: 0.18, attack: 0.02 })
    },
  },
  buy: {
    seconds: 0.5,
    level: -25,
    takes: 3,
    gap: 60,
    draw: (t) => {
      coins(t, 2, 0.06, 0.5, false)
      t.room(0.12, 0.3)
    },
  },
  sell: {
    seconds: 0.8,
    level: -23,
    takes: 3,
    gap: 60,
    draw: (t) => {
      coins(t, 5, 0.052, 0.5)
      t.room(0.15, 0.35)
    },
  },
  // Fusion et niveau gagné : trois coups d'enclume qui montent
  merge: {
    seconds: 1.4,
    level: -19,
    gap: 100,
    draw: (t) => {
      for (const [i, f] of [440, 554, 659].entries()) {
        t.strike(BODIES.anvil, f, { at: i * 0.12, gain: 0.45 + i * 0.12, decay: 0.7 + i * 0.3 })
        t.noise('highpass', 3000, { at: i * 0.12, dur: 0.025, gain: 0.3 })
      }
      thud(t, 0.24, 140, 0.18, 0.7)
      t.room(0.3, 0.7)
    },
  },
  // Nouvelle caravane : roues qui cahotent, grelots de l'attelage
  caravan: {
    seconds: 1.5,
    level: -25,
    gap: 400,
    draw: (t) => {
      t.noise('lowpass', 420, { dur: 1.3, gain: 0.7, attack: 0.25, curve: 1.2 })
      for (let i = 0; i < 8; i++) {
        const at = 0.05 + i * 0.145
        t.strike(BODIES.wood, t.between(230, 330), { at, gain: 0.75, decay: 1.2 })
        t.strike(BODIES.coin, t.between(3100, 3500), { at: at + 0.05, gain: 0.1 })
      }
      t.room(0.15, 0.4)
    },
  },
  pin: {
    seconds: 0.2,
    level: -27,
    gap: 60,
    draw: (t) => {
      t.strike(BODIES.steel, 1500, { gain: 0.35, decay: 0.4 })
      t.strike(BODIES.wood, 480, { at: 0.012, gain: 0.8 })
    },
  },
  // Action refusée : deux coups mats
  error: {
    seconds: 0.35,
    level: -25,
    gap: 150,
    draw: (t) => {
      for (const [at, f] of [
        [0, 196],
        [0.1, 165],
      ] as const) {
        t.tone(f, f * 0.96, { shape: 'triangle', at, dur: 0.13, gain: 0.7, attack: 0.005 })
        t.strike(BODIES.wood, f, { at, gain: 0.7 })
      }
    },
  },
  // Passage de l'étendard : un grand tissu claque au vent
  banner: {
    seconds: 0.95,
    level: -26,
    takes: 2,
    gap: 200,
    draw: (t) => {
      t.noise('bandpass', 380, { dur: 0.6, gain: 1, q: 0.9, to: 1100, attack: 0.22, curve: 1.3 })
      for (const at of [0.2, 0.31, 0.4]) {
        t.noise('lowpass', 1100, { at, dur: 0.08, gain: t.between(0.6, 1), attack: 0.012 })
      }
      t.room(0.12, 0.35)
    },
  },
  // Relique ou récompense choisie : arpège de cristal
  relic: {
    seconds: 1.9,
    level: -22,
    gap: 150,
    draw: (t) => {
      for (const [i, f] of [587, 740, 880, 1175].entries()) {
        t.strike(BODIES.bell, f, { at: i * 0.075, gain: 0.34, decay: 0.6 })
      }
      t.noise('highpass', 5500, { at: 0.1, dur: 0.6, gain: 0.05, attack: 0.15 })
      t.room(0.45, 1.1)
    },
  },
  // Déblocage permanent : cloche et cuivres
  unlock: {
    seconds: 2.4,
    level: -18,
    gap: 300,
    lead: true,
    draw: (t) => {
      t.strike(BODIES.bell, 440, { gain: 0.5, decay: 1 })
      for (const f of [220, 294, 370]) t.brass(f, { at: 0.1, dur: 0.95, gain: 0.2, bright: 1.1 })
      t.strike(BODIES.bell, 880, { at: 0.24, gain: 0.35, decay: 0.8 })
      t.room(0.4, 1.1)
    },
  },
  // Événement sur la route : deux cloches lointaines, intervalle en suspens
  event: {
    seconds: 2.6,
    level: -22,
    gap: 1000,
    draw: (t) => {
      t.strike(BODIES.bell, 330, { gain: 0.45, decay: 1 })
      t.strike(BODIES.bell, 466, { at: 0.42, gain: 0.35, decay: 1 })
      t.room(0.55, 1.4)
    },
  },
} as const satisfies Record<string, Recipe>

export type Cue = keyof typeof SOUNDS
export const CUES = Object.keys(SOUNDS) as Cue[]

export const recipe = (cue: Cue): Recipe => SOUNDS[cue]

/** Fréquence d'échantillonnage des bruitages ; le navigateur convertit à la lecture. */
export const SOUND_RATE = 32000

/** Dessine une prise d'un bruitage : la même prise redonne toujours le même son. */
export function renderSound(cue: Cue, take = 0, rate = SOUND_RATE): Float32Array {
  const { seconds, level, draw } = recipe(cue)
  const track = new Track(rate, seconds, CUES.indexOf(cue) * 97 + take)
  draw(track)
  return track.finish(level)
}
