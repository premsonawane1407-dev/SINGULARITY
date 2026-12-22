/**
 * The building blocks every sound is made from: enveloped tones, filtered noise, a synthesised hall reverb.
 * Everything works on any BaseAudioContext, so each sound can also be rendered offline and measured by a test.
 */

export interface Kit {
  ctx: BaseAudioContext;
  /** Direct output. */
  out: AudioNode;
  /** Send into the reverb (which feeds `out`). */
  wet: AudioNode;
  /** Two seconds of white noise, shared by every noise patch. */
  noise: AudioBuffer;
}

/** Deterministic noise (mulberry32): the reverb and the hiss are the same on every run. */
function noiseSource(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

export function noiseBuffer(ctx: BaseAudioContext, seconds: number, seed = 1): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const next = noiseSource(seed);
  for (let i = 0; i < data.length; i++) data[i] = next();
  return buffer;
}

/** A stereo hall: decaying noise, different in each ear. */
function hall(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    const next = noiseSource(11 + channel);
    for (let i = 0; i < length; i++) data[i] = next() * Math.pow(1 - i / length, 2.6) * 0.5;
  }
  return buffer;
}

export function createKit(ctx: BaseAudioContext, out: AudioNode): Kit {
  const wet = ctx.createConvolver();
  wet.buffer = hall(ctx, 2.8);
  const level = ctx.createGain();
  level.gain.value = 0.34;
  wet.connect(level).connect(out);
  return { ctx, out, wet, noise: noiseBuffer(ctx, 2) };
}

export interface ToneSpec {
  freq: number;
  /** Glide to this frequency over the duration. */
  to?: number;
  dur: number;
  level: number;
  type?: OscillatorType;
  attack?: number;
  /** 0 … 1: share also sent to the reverb. */
  wet?: number;
  detune?: number;
  /** −1 left … 1 right. */
  pan?: number;
}

function envelope(kit: Kit, at: number, level: number, attack: number, dur: number, wet: number, pan: number): GainNode {
  const gain = kit.ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(attack + 0.01, dur));
  let tail: AudioNode = gain;
  if (pan !== 0) {
    const panner = kit.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    gain.connect(panner);
    tail = panner;
  }
  tail.connect(kit.out);
  if (wet > 0) {
    const send = kit.ctx.createGain();
    send.gain.value = wet;
    tail.connect(send).connect(kit.wet);
  }
  return gain;
}

export function tone(kit: Kit, at: number, spec: ToneSpec): void {
  const osc = kit.ctx.createOscillator();
  osc.type = spec.type ?? 'sine';
  osc.frequency.setValueAtTime(spec.freq, at);
  if (spec.to) osc.frequency.exponentialRampToValueAtTime(spec.to, at + spec.dur);
  if (spec.detune) osc.detune.value = spec.detune;
  osc.connect(envelope(kit, at, spec.level, spec.attack ?? 0.006, spec.dur, spec.wet ?? 0, spec.pan ?? 0));
  osc.start(at);
  osc.stop(at + spec.dur + 0.05);
}

export interface HissSpec {
  dur: number;
  level: number;
  freq: number;
  to?: number;
  filter?: BiquadFilterType;
  q?: number;
  attack?: number;
  wet?: number;
  pan?: number;
}

/** A burst or sweep of filtered noise. */
export function hiss(kit: Kit, at: number, spec: HissSpec): void {
  const source = kit.ctx.createBufferSource();
  source.buffer = kit.noise;
  source.loop = true;
  const filter = kit.ctx.createBiquadFilter();
  filter.type = spec.filter ?? 'bandpass';
  filter.Q.value = spec.q ?? 1;
  filter.frequency.setValueAtTime(spec.freq, at);
  if (spec.to) filter.frequency.exponentialRampToValueAtTime(spec.to, at + spec.dur);
  source.connect(filter).connect(envelope(kit, at, spec.level, spec.attack ?? 0.004, spec.dur, spec.wet ?? 0, spec.pan ?? 0));
  source.start(at);
  source.stop(at + spec.dur + 0.05);
}

/** A struck bell: a fundamental with quieter, faster-fading partials. */
export function bell(kit: Kit, at: number, freq: number, level: number, dur = 1.6, pan = 0): void {
  tone(kit, at, { freq, dur, level, wet: 0.8, pan });
  tone(kit, at, { freq: freq * 2.01, dur: dur * 0.55, level: level * 0.32, wet: 0.6, pan });
  tone(kit, at, { freq: freq * 3.02, dur: dur * 0.3, level: level * 0.14, wet: 0.5, pan });
}

/** A deep impact felt more than heard. */
export function boom(kit: Kit, at: number, level: number, dur = 1.2): void {
  tone(kit, at, { freq: 110, to: 32, dur, level, attack: 0.004, wet: 0.4 });
  hiss(kit, at, { dur: dur * 0.6, level: level * 0.5, freq: 260, to: 60, filter: 'lowpass', wet: 0.7 });
}
