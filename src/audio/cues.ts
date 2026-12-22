/**
 * Every one-shot sound of the game, by name. All synthesised: nothing recorded, nothing to license.
 * `pitch` is a frequency in Hz or a 0 … 1 value, as each cue says.
 */
import { bell, boom, hiss, tone, type Kit } from './kit';

export interface CueOptions {
  pitch?: number;
  level?: number;
  pan?: number;
}

type Patch = (kit: Kit, at: number, o: Required<CueOptions>) => void;

const arpeggio = (kit: Kit, at: number, freqs: readonly number[], step: number, level: number, dur: number) =>
  freqs.forEach((f, i) => bell(kit, at + i * step, f, level, dur, (i / Math.max(1, freqs.length - 1) - 0.5) * 0.7));

export const CUES = {
  // ── interface ──────────────────────────────────────────────────────────────────────────────
  hover: (k, t) => {
    hiss(k, t, { dur: 0.028, level: 0.05, freq: 3400, q: 2 });
    tone(k, t, { freq: 1760, dur: 0.05, level: 0.022, wet: 0.2 });
  },
  move: (k, t) => {
    tone(k, t, { freq: 932, to: 1109, dur: 0.07, level: 0.06, wet: 0.25 });
    hiss(k, t, { dur: 0.02, level: 0.04, freq: 4200, q: 2 });
  },
  select: (k, t) => {
    hiss(k, t, { dur: 0.03, level: 0.09, freq: 2600, q: 1.5 });
    tone(k, t, { freq: 523.25, dur: 0.12, level: 0.1, type: 'triangle', wet: 0.3 });
    tone(k, t + 0.055, { freq: 783.99, dur: 0.22, level: 0.09, type: 'triangle', wet: 0.5 });
  },
  confirm: (k, t) => {
    boom(k, t, 0.34, 0.7);
    arpeggio(k, t + 0.02, [392, 587.33, 880], 0.06, 0.09, 1.4);
  },
  back: (k, t) => {
    tone(k, t, { freq: 440, dur: 0.1, level: 0.09, type: 'triangle', wet: 0.3 });
    tone(k, t + 0.06, { freq: 293.66, dur: 0.18, level: 0.08, type: 'triangle', wet: 0.4 });
  },
  tab: (k, t) => {
    hiss(k, t, { dur: 0.045, level: 0.1, freq: 1900, q: 3 });
    tone(k, t, { freq: 660, dur: 0.08, level: 0.06, wet: 0.2 });
  },
  toggleOn: (k, t) => {
    hiss(k, t, { dur: 0.02, level: 0.12, freq: 2200, q: 4 });
    tone(k, t + 0.01, { freq: 587, to: 880, dur: 0.11, level: 0.08, wet: 0.2 });
  },
  toggleOff: (k, t) => {
    hiss(k, t, { dur: 0.02, level: 0.12, freq: 1500, q: 4 });
    tone(k, t + 0.01, { freq: 587, to: 392, dur: 0.11, level: 0.08, wet: 0.2 });
  },
  /** pitch: 0 … 1, the slider's position. */
  slider: (k, t, o) => {
    tone(k, t, { freq: 330 * Math.pow(2, 2 * o.pitch), dur: 0.045, level: 0.05, type: 'triangle' });
  },
  open: (k, t) => {
    hiss(k, t, { dur: 0.26, level: 0.09, freq: 500, to: 3600, q: 0.8, attack: 0.09, wet: 0.5 });
    tone(k, t, { freq: 196, to: 392, dur: 0.24, level: 0.07, wet: 0.4 });
  },
  close: (k, t) => {
    hiss(k, t, { dur: 0.22, level: 0.08, freq: 3200, to: 400, q: 0.8, attack: 0.03, wet: 0.4 });
    tone(k, t, { freq: 392, to: 196, dur: 0.2, level: 0.06, wet: 0.3 });
  },
  denied: (k, t) => {
    tone(k, t, { freq: 146.83, dur: 0.11, level: 0.12, type: 'square' });
    tone(k, t + 0.14, { freq: 138.59, dur: 0.16, level: 0.12, type: 'square', wet: 0.2 });
  },
  pause: (k, t) => {
    tone(k, t, { freq: 440, to: 110, dur: 0.4, level: 0.1, wet: 0.6 });
    hiss(k, t, { dur: 0.35, level: 0.07, freq: 2400, to: 200, q: 0.7, wet: 0.4 });
  },
  resume: (k, t) => {
    tone(k, t, { freq: 130, to: 520, dur: 0.3, level: 0.09, wet: 0.5 });
    hiss(k, t, { dur: 0.28, level: 0.07, freq: 300, to: 2800, q: 0.7, attack: 0.1, wet: 0.3 });
  },
  page: (k, t) => {
    hiss(k, t, { dur: 0.13, level: 0.13, freq: 2800, to: 1100, q: 0.6, attack: 0.02, wet: 0.15 });
  },
  shutter: (k, t) => {
    hiss(k, t, { dur: 0.05, level: 0.24, freq: 3000, q: 0.8 });
    hiss(k, t + 0.09, { dur: 0.07, level: 0.18, freq: 1800, q: 0.8 });
  },

  // ── moments ────────────────────────────────────────────────────────────────────────────────
  begin: (k, t) => {
    boom(k, t, 0.5, 2.2);
    hiss(k, t, { dur: 2.2, level: 0.12, freq: 200, to: 5200, q: 0.9, attack: 1.4, wet: 0.8 });
    [110, 164.81, 220, 329.63].forEach((f, i) => tone(k, t + 0.08 * i, { freq: f, dur: 2.6, level: 0.07, type: i < 2 ? 'sine' : 'triangle', attack: 0.5, wet: 0.9 }));
    arpeggio(k, t + 0.5, [659.25, 987.77, 1318.5], 0.16, 0.06, 2.2);
  },
  warp: (k, t) => {
    hiss(k, t, { dur: 1.5, level: 0.3, freq: 80, to: 3400, q: 1.4, attack: 0.9, wet: 0.5 });
    tone(k, t, { freq: 46, to: 370, dur: 1.45, level: 0.2, type: 'sawtooth', attack: 0.8, wet: 0.4 });
    tone(k, t, { freq: 69, to: 555, dur: 1.45, level: 0.08, type: 'sawtooth', attack: 0.9, wet: 0.5, detune: 9 });
  },
  arrive: (k, t) => {
    boom(k, t, 0.55, 1.8);
    arpeggio(k, t + 0.1, [293.66, 440, 659.25, 880], 0.09, 0.07, 2.4);
  },
  discovery: (k, t) => {
    arpeggio(k, t, [1318.5, 1661.2, 1975.5], 0.085, 0.07, 1.5);
    hiss(k, t, { dur: 0.7, level: 0.03, freq: 7000, q: 0.6, attack: 0.15, wet: 1 });
  },
  objective: (k, t) => {
    [392, 523.25, 659.25, 1046.5].forEach((f, i) => tone(k, t + i * 0.09, { freq: f, dur: 0.9, level: 0.09, type: 'triangle', wet: 0.7 }));
    bell(k, t + 0.36, 1568, 0.05, 1.8);
    boom(k, t, 0.2, 0.6);
  },
  rank: (k, t) => {
    boom(k, t, 0.4, 1.4);
    [261.63, 329.63, 392, 523.25].forEach((f) => tone(k, t + 0.05, { freq: f, dur: 1.9, level: 0.06, type: 'triangle', attack: 0.12, wet: 0.8 }));
    arpeggio(k, t + 0.3, [783.99, 1046.5, 1318.5, 1568, 2093], 0.1, 0.055, 2);
  },

  // ── black hole ─────────────────────────────────────────────────────────────────────────────
  lensingOn: (k, t) => {
    tone(k, t, { freq: 90, to: 360, dur: 0.9, level: 0.14, attack: 0.25, wet: 0.8 });
    tone(k, t, { freq: 93, to: 372, dur: 0.9, level: 0.1, type: 'triangle', attack: 0.3, wet: 0.8 });
  },
  lensingOff: (k, t) => {
    tone(k, t, { freq: 360, to: 90, dur: 0.8, level: 0.14, wet: 0.7 });
    tone(k, t, { freq: 372, to: 93, dur: 0.8, level: 0.1, type: 'triangle', wet: 0.7 });
  },
  launchPhoton: (k, t) => {
    tone(k, t, { freq: 2400, to: 320, dur: 0.35, level: 0.1, type: 'sawtooth', wet: 0.6 });
    hiss(k, t, { dur: 0.2, level: 0.08, freq: 5200, to: 1200, wet: 0.5 });
  },
  launchProbe: (k, t) => {
    tone(k, t, { freq: 180, to: 62, dur: 0.3, level: 0.22, wet: 0.3 });
    hiss(k, t, { dur: 0.55, level: 0.14, freq: 1400, to: 280, q: 0.9, wet: 0.5 });
  },
  launchStar: (k, t) => {
    boom(k, t, 0.34, 1.1);
    bell(k, t + 0.05, 220, 0.1, 2.2);
  },
  /** Something crosses the horizon: the sound falls away to nothing. */
  captured: (k, t) => {
    tone(k, t, { freq: 420, to: 24, dur: 1.5, level: 0.16, wet: 0.5 });
    hiss(k, t, { dur: 1.3, level: 0.1, freq: 1600, to: 45, filter: 'lowpass', wet: 0.6 });
  },
  camera: (k, t) => {
    hiss(k, t, { dur: 0.9, level: 0.11, freq: 180, to: 900, q: 0.7, attack: 0.45, wet: 0.6 });
  },

  // ── flight ─────────────────────────────────────────────────────────────────────────────────
  engineStart: (k, t) => {
    boom(k, t, 0.42, 1);
    hiss(k, t, { dur: 1.4, level: 0.2, freq: 90, to: 700, filter: 'lowpass', attack: 0.5, wet: 0.3 });
    tone(k, t + 0.2, { freq: 55, to: 82, dur: 1.2, level: 0.12, type: 'sawtooth', attack: 0.4 });
  },
  cockpit: (k, t) => {
    hiss(k, t, { dur: 0.05, level: 0.22, freq: 900, q: 2 });
    tone(k, t + 0.03, { freq: 120, to: 70, dur: 0.12, level: 0.16, type: 'square' });
    tone(k, t + 0.1, { freq: 1046.5, dur: 0.09, level: 0.05 });
  },
  /** An incoming transmission, before the commentary text. */
  comms: (k, t) => {
    hiss(k, t, { dur: 0.09, level: 0.07, freq: 2500, q: 1 });
    tone(k, t + 0.05, { freq: 1174.7, dur: 0.07, level: 0.06 });
    tone(k, t + 0.14, { freq: 1568, dur: 0.11, level: 0.06, wet: 0.3 });
  },
  warning: (k, t) => {
    for (let i = 0; i < 3; i++) tone(k, t + i * 0.17, { freq: 880, dur: 0.1, level: 0.11, type: 'square' });
  },
  failed: (k, t) => {
    [392, 311.13, 233.08, 155.56].forEach((f, i) => tone(k, t + i * 0.22, { freq: f, dur: 0.9, level: 0.11, type: 'triangle', wet: 0.7 }));
    boom(k, t + 0.66, 0.4, 1.6);
  },
  horizon: (k, t) => {
    tone(k, t, { freq: 140, to: 18, dur: 3.2, level: 0.4, wet: 0.8 });
    hiss(k, t, { dur: 2.8, level: 0.2, freq: 2400, to: 40, filter: 'lowpass', wet: 0.9 });
  },

  // ── Sol System ─────────────────────────────────────────────────────────────────────────────
  /** pitch: the world's note in Hz. */
  world: (k, t, o) => {
    bell(k, t, o.pitch || 440, 0.12, 2.2, o.pan);
    tone(k, t, { freq: (o.pitch || 440) / 4, dur: 1.1, level: 0.08, attack: 0.08, wet: 0.5 });
  },
  /** pitch: the world's note in Hz — it has gone once round the Sun. */
  orbitChime: (k, t, o) => {
    bell(k, t, o.pitch || 660, 0.035 * o.level, 1.8, o.pan);
  },
  flyTo: (k, t) => {
    hiss(k, t, { dur: 1.1, level: 0.12, freq: 240, to: 2100, q: 1.1, attack: 0.6, wet: 0.7 });
    tone(k, t, { freq: 130, to: 196, dur: 1.1, level: 0.05, attack: 0.4, wet: 0.6 });
  },
  /** pitch: 0 … 1, how fast time now runs. */
  timeRate: (k, t, o) => {
    const n = 2 + Math.round(o.pitch * 4);
    for (let i = 0; i < n; i++) hiss(k, t + i * (0.085 - o.pitch * 0.055), { dur: 0.018, level: 0.13, freq: 2400 + 800 * o.pitch, q: 6 });
  },
  signalSend: (k, t) => {
    [1568, 2093, 1760, 2349, 2093, 2637].forEach((f, i) => tone(k, t + i * 0.055, { freq: f, dur: 0.05, level: 0.055, type: 'square', wet: 0.4 }));
  },
  signalArrive: (k, t) => {
    for (let i = 0; i < 4; i++) tone(k, t + i * 0.23, { freq: 1318.5, dur: 0.5, level: 0.1 * Math.pow(0.55, i), wet: 0.9, pan: i % 2 === 0 ? -0.4 : 0.4 });
  },

  // ── Gravity Lab ────────────────────────────────────────────────────────────────────────────
  /** pitch: the new body's note in Hz. */
  launch: (k, t, o) => {
    hiss(k, t, { dur: 0.32, level: 0.13, freq: 700, to: 3200, q: 0.9, attack: 0.03, wet: 0.4 });
    tone(k, t, { freq: (o.pitch || 330) * 1.5, to: o.pitch || 330, dur: 0.45, level: 0.12, type: 'triangle', wet: 0.6, pan: o.pan });
  },
  /** pitch: the body's note — it is passing closest to its star. */
  periapsis: (k, t, o) => {
    tone(k, t, { freq: o.pitch || 440, dur: 0.9, level: 0.05 * o.level, wet: 0.9, pan: o.pan });
    tone(k, t, { freq: (o.pitch || 440) * 2, dur: 0.4, level: 0.012 * o.level, wet: 0.7, pan: o.pan });
  },
  /** level: how massive the collision was. */
  impact: (k, t, o) => {
    boom(k, t, 0.18 + 0.34 * o.level, 0.5 + o.level);
    hiss(k, t, { dur: 0.3 + o.level * 0.4, level: 0.1 + 0.14 * o.level, freq: 1800, to: 200, filter: 'lowpass', wet: 0.6, pan: o.pan });
  },
  escape: (k, t, o) => {
    tone(k, t, { freq: 520, to: 2080, dur: 1.6, level: 0.06, attack: 0.3, wet: 1, pan: o.pan });
    tone(k, t, { freq: 527, to: 2108, dur: 1.6, level: 0.04, attack: 0.4, wet: 1, pan: -o.pan });
  },
  materialise: (k, t) => {
    hiss(k, t, { dur: 0.6, level: 0.09, freq: 4200, to: 600, q: 1.6, attack: 0.2, wet: 0.8 });
    arpeggio(k, t, [440, 554.37, 659.25, 880], 0.07, 0.045, 1.1);
  },
  vanish: (k, t) => {
    hiss(k, t, { dur: 0.45, level: 0.14, freq: 300, to: 4200, q: 1.2, attack: 0.3, wet: 0.5 });
    tone(k, t, { freq: 660, to: 110, dur: 0.45, level: 0.08, wet: 0.4 });
  },
} satisfies Record<string, Patch>;

export type Cue = keyof typeof CUES;

export function playCue(kit: Kit, cue: Cue, at: number, options: CueOptions = {}): void {
  (CUES[cue] as Patch)(kit, at, { pitch: options.pitch ?? 0, level: options.level ?? 1, pan: options.pan ?? 0 });
}
