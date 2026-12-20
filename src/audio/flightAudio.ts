/**
 * Procedural sound for the pilot (Milestone 08, decision Q-05 answered with the recommendation: synthesis, no recorded assets, so
 * nothing to license and everything works offline). Three layers, all made of oscillators and filtered noise:
 *
 *  - a low drone whose pitch falls and whose level rises as the ship goes deeper (and whose beat slows with the time dilation);
 *  - a rushing wind, band-passed noise whose level follows the speed (β²) and brightens with the Lorentz factor;
 *  - the engine, low-passed noise that follows the thrust, with a short rise and fall.
 *
 * It starts only after a user gesture (browsers refuse earlier) and is silent until `update` is called.
 */

export interface AudioLevels {
  /** 0 … 1 */
  thrust: number;
  /** v / c, 0 … 1 */
  speed: number;
  /** 0 (far) … 1 (at the horizon). */
  depth: number;
  /** dt/dτ, ≥ 1. */
  dilation: number;
  /** 0 … 1: tidal stress as a fraction of the lethal value. */
  tide: number;
}

export class FlightAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private droneA: OscillatorNode | null = null;
  private droneB: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private muted = false;
  private sources: AudioScheduledSourceNode[] = [];

  get running(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  /** Create (first time) and resume the audio graph. Call from a click or key press. */
  start(): void {
    const Ctor = typeof window === 'undefined' ? undefined : window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      if (!this.ctx) this.build(new Ctor());
      void this.ctx?.resume();
    } catch {
      this.ctx = null; // no audio: the game is silent, nothing else changes
    }
  }

  private noise(ctx: AudioContext): AudioBufferSourceNode {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // brown-ish noise: integrated white noise, pulled back to zero
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = last * 3.5;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    return src;
  }

  private build(ctx: AudioContext): void {
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.5;
    const limiter = ctx.createDynamicsCompressor();
    master.connect(limiter);
    limiter.connect(ctx.destination);
    this.master = master;

    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0;
    this.droneA = ctx.createOscillator();
    this.droneB = ctx.createOscillator();
    this.droneA.type = 'sine';
    this.droneB.type = 'triangle';
    this.droneA.frequency.value = 55;
    this.droneB.frequency.value = 55.4;
    this.droneA.connect(this.droneGain);
    this.droneB.connect(this.droneGain);
    this.droneGain.connect(master);

    const wind = this.noise(ctx);
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 400;
    this.windFilter.Q.value = 0.7;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    wind.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(master);

    const engine = this.noise(ctx);
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 160;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    engine.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(master);

    for (const s of [this.droneA, this.droneB, wind, engine]) {
      s.start();
      this.sources.push(s);
    }
  }

  update(l: AudioLevels): void {
    const ctx = this.ctx;
    if (!ctx || !this.droneA || !this.droneB || !this.droneGain || !this.windGain || !this.windFilter || !this.engineGain || !this.engineFilter) return;
    const now = ctx.currentTime;
    const ease = 0.12;
    const depth = Math.max(0, Math.min(1, l.depth));
    const base = 62 * Math.pow(1 - 0.55 * depth, 1.2) / Math.pow(Math.max(1, l.dilation), 0.12);
    this.droneA.frequency.setTargetAtTime(base, now, 0.3);
    this.droneB.frequency.setTargetAtTime(base * (1 + 0.008 + 0.02 * l.tide), now, 0.3);
    this.droneGain.gain.setTargetAtTime(0.06 + 0.14 * depth + 0.12 * l.tide, now, 0.4);
    const speed = Math.max(0, Math.min(0.9999, l.speed));
    const gamma = 1 / Math.sqrt(1 - speed * speed);
    this.windGain.gain.setTargetAtTime(0.5 * speed * speed, now, ease);
    this.windFilter.frequency.setTargetAtTime(300 + 500 * Math.min(gamma, 8), now, ease);
    this.engineGain.gain.setTargetAtTime(0.85 * Math.max(0, Math.min(1, l.thrust)), now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(120 + 260 * Math.max(0, Math.min(1, l.thrust)), now, 0.08);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.05);
  }

  /** Fade everything out and keep the context for the next flight. */
  silence(): void {
    this.update({ thrust: 0, speed: 0, depth: 0, dilation: 1, tide: 0 });
    if (this.ctx && this.droneGain) this.droneGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
  }

  dispose(): void {
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
    }
    this.sources = [];
    void this.ctx?.close();
    this.ctx = null;
  }
}
