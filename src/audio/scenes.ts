/**
 * The score and the room tone of each place, generated as it plays. Music and ambience are separate layers with their own
 * volume. A scene schedules a little ahead of time (`schedule`), and some of it reacts to what is on screen (`react`).
 */
import { bell, tone, type Kit } from './kit';

export type Place = 'none' | 'home' | 'blackhole' | 'solar' | 'gravity' | 'flight';

export interface Reactive {
  /** 0 = far from the black hole, 1 = as close as the camera goes. */
  proximity: number;
  /** Black-hole spin, 0 … 1. */
  spin: number;
}

export interface Scene {
  schedule(until: number): void;
  react(r: Reactive): void;
  stop(at: number): void;
}

const CHORDS: Record<Exclude<Place, 'none'>, ReadonlyArray<readonly number[]>> = {
  home: [
    [73.42, 110, 174.61, 261.63, 329.63],
    [58.27, 87.31, 146.83, 220, 261.63],
    [87.31, 130.81, 220, 329.63, 392],
    [65.41, 98, 164.81, 293.66, 392],
  ],
  blackhole: [
    [73.42, 110, 146.83],
    [69.3, 103.83, 155.56],
  ],
  solar: [
    [87.31, 130.81, 164.81, 220, 246.94],
    [65.41, 98, 164.81, 246.94, 293.66],
    [98, 146.83, 196, 246.94, 369.99],
    [82.41, 123.47, 164.81, 246.94, 329.63],
  ],
  gravity: [
    [55, 110, 164.81, 261.63],
    [43.65, 87.31, 130.81, 220],
  ],
  flight: [
    [36.71, 73.42, 110],
    [34.65, 69.3, 103.83],
  ],
};

const MELODY: Partial<Record<Place, readonly number[]>> = {
  home: [587.33, 698.46, 783.99, 880, 1046.5, 1174.66],
  blackhole: [146.83, 220, 293.66],
  solar: [659.25, 783.99, 880, 987.77, 1174.66, 1318.51],
};

const PLUCKS = [220, 261.63, 293.66, 329.63, 392, 440, 523.25];
const PATTERN = [0, 3, 5, 3, 1, 4, 6, 4];

function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

/** A soft sustained note: two detuned oscillators behind a low-pass, swelling in and out. */
function pad(kit: Kit, at: number, freq: number, dur: number, level: number, cutoff: number): void {
  const filter = kit.ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const gain = kit.ctx.createGain();
  const rise = Math.min(3, dur * 0.35);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + rise);
  gain.gain.setValueAtTime(level, at + dur - rise);
  gain.gain.linearRampToValueAtTime(0, at + dur);
  filter.connect(gain).connect(kit.out);
  const send = kit.ctx.createGain();
  send.gain.value = 0.55;
  gain.connect(send).connect(kit.wet);
  for (const [type, detune] of [['sawtooth', -6], ['triangle', 7]] as const) {
    const osc = kit.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = detune;
    osc.connect(filter);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }
}

interface Layer {
  source: AudioScheduledSourceNode;
  gain: GainNode;
  filter: BiquadFilterNode | null;
}

export function createScene(place: Exclude<Place, 'none'>, music: Kit, ambience: Kit, at: number): Scene {
  const ctx = music.ctx;
  const rand = random(place.length * 977 + 13);
  const layers: Layer[] = [];
  const lfos: OscillatorNode[] = [];

  // each scene has its own faders, so leaving a place fades it out whatever it had already scheduled
  const fader = (kit: Kit, fadeIn: number) => {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(1, at + fadeIn);
    gain.connect(kit.out);
    return gain;
  };
  const musicOut = fader(music, 1.2);
  const ambienceOut = fader(ambience, 2.2);
  const m: Kit = { ...music, out: musicOut };
  const a: Kit = { ...ambience, out: ambienceOut };

  const hum = (freq: number, level: number, type: OscillatorType, cutoff = 0): Layer => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = level;
    let filter: BiquadFilterNode | null = null;
    if (cutoff) {
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      osc.connect(filter).connect(gain).connect(a.out);
    } else osc.connect(gain).connect(a.out);
    osc.start(at);
    const layer = { source: osc, gain, filter };
    layers.push(layer);
    return layer;
  };
  const wind = (freq: number, level: number, type: BiquadFilterType, q: number): Layer => {
    const source = ctx.createBufferSource();
    source.buffer = a.noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = level;
    source.connect(filter).connect(gain).connect(a.out);
    source.start(at);
    const layer = { source, gain, filter };
    layers.push(layer);
    return layer;
  };
  const breathe = (param: AudioParam, rate: number, depth: number): OscillatorNode => {
    const lfo = ctx.createOscillator();
    const amount = ctx.createGain();
    lfo.frequency.value = rate;
    amount.gain.value = depth;
    lfo.connect(amount).connect(param);
    lfo.start(at);
    lfos.push(lfo);
    return lfo;
  };

  let rumble: Layer | null = null;
  let shimmer: Layer[] = [];
  let heartbeat: OscillatorNode | null = null;
  let deep: Layer | null = null;

  if (place === 'blackhole') {
    deep = hum(36.71, 0.16, 'sine');
    hum(55.2, 0.07, 'triangle', 180);
    rumble = wind(110, 0.34, 'lowpass', 0.7);
    heartbeat = breathe(rumble.gain.gain, 0.22, 0.14);
    shimmer = [hum(1174.7, 0, 'sine'), hum(1180.1, 0, 'sine')];
  } else if (place === 'home') {
    const air = wind(520, 0.05, 'bandpass', 0.5);
    breathe((air.filter as BiquadFilterNode).frequency, 0.045, 260);
    hum(36.71, 0.05, 'sine');
  } else if (place === 'solar') {
    const solarWind = wind(760, 0.045, 'bandpass', 0.8);
    breathe((solarWind.filter as BiquadFilterNode).frequency, 0.06, 420);
    breathe(solarWind.gain.gain, 0.09, 0.02);
    hum(65.41, 0.05, 'sine');
  } else if (place === 'gravity') {
    hum(60, 0.035, 'sine');
    hum(120.3, 0.012, 'triangle', 400);
    wind(2600, 0.012, 'highpass', 0.5);
  }

  const chords = CHORDS[place];
  const melody = MELODY[place];
  const chordSeconds = place === 'blackhole' || place === 'flight' ? 14 : place === 'gravity' ? 12 : 9;
  const padLevel = place === 'blackhole' ? 0.035 : place === 'flight' ? 0.05 : place === 'gravity' ? 0.022 : 0.034;
  const cutoff = place === 'solar' ? 1100 : place === 'home' ? 850 : 480;
  let chord = 0;
  let nextChord = at + 0.05;
  let nextNote = at + 2;
  let step = 0;
  let nextStep = at + 1;

  return {
    schedule(until) {
      while (nextChord < until) {
        for (const f of chords[chord % chords.length]!) pad(m, nextChord, f, chordSeconds + 2.5, padLevel, cutoff);
        chord += 1;
        nextChord += chordSeconds;
      }
      while (melody && nextNote < until) {
        const f = melody[Math.floor(rand() * melody.length)]!;
        bell(m, nextNote, f, place === 'blackhole' ? 0.06 : 0.032, place === 'blackhole' ? 5 : 3, rand() * 1.2 - 0.6);
        nextNote += (place === 'blackhole' ? 6 : place === 'solar' ? 2.4 : 1.8) * (0.7 + rand() * 1.3);
      }
      while (place === 'gravity' && nextStep < until) {
        if (rand() > 0.18) {
          const f = PLUCKS[PATTERN[step % PATTERN.length]!]! / (step % 16 < 8 ? 1 : 1.25);
          tone(m, nextStep, { freq: f, dur: 0.34, level: 0.045, type: 'triangle', wet: 0.45, pan: ((step % 4) - 1.5) / 3 });
        }
        step += 1;
        nextStep += 0.375; // eighth notes at 80 to the minute
      }
    },
    react({ proximity, spin }) {
      if (place !== 'blackhole') return;
      const now = ctx.currentTime;
      const p = Math.max(0, Math.min(1, proximity));
      rumble?.gain.gain.setTargetAtTime(0.22 + 0.55 * p, now, 0.6);
      rumble?.filter?.frequency.setTargetAtTime(80 + 190 * p, now, 0.6);
      deep?.gain.gain.setTargetAtTime(0.1 + 0.16 * p, now, 0.6);
      // the pulse quickens with the spin
      heartbeat?.frequency.setTargetAtTime(0.18 + 1.5 * Math.abs(spin), now, 0.8);
      for (const s of shimmer) s.gain.gain.setTargetAtTime(0.012 * p * p, now, 0.8);
    },
    stop(when) {
      for (const g of [musicOut, ambienceOut]) {
        g.gain.cancelScheduledValues(when);
        g.gain.setValueAtTime(g.gain.value, when);
        g.gain.linearRampToValueAtTime(0, when + 1.4);
      }
      for (const l of layers) l.source.stop(when + 1.5);
      for (const l of lfos) l.stop(when + 1.5);
      nextChord = nextNote = nextStep = Number.POSITIVE_INFINITY;
    },
  };
}
