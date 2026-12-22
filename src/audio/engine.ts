/**
 * The one sound engine: a shared audio context, a mixer (master, music, ambience, effects), the current place's score,
 * and every one-shot cue. Silent until the player has clicked or pressed a key, as browsers require; under test
 * automation no audio is created, but what would have played is still recorded (`history`) so it can be checked.
 */
import { progressStore } from '../progress/progressStore';
import { playCue, type Cue, type CueOptions } from './cues';
import { createKit, type Kit } from './kit';
import { createScene, type Place, type Reactive, type Scene } from './scenes';

/** Shortest time between two of the same sound, seconds. */
const SPACING: Partial<Record<Cue, number>> = { hover: 0.04, move: 0.05, slider: 0.055, periapsis: 0.09, orbitChime: 0.14, impact: 0.08, launch: 0.08, escape: 0.4, warning: 1.2 };

/** Cues that a single press must not stack up (the click, then the change it causes). */
const PRESS: ReadonlySet<Cue> = new Set<Cue>(['select', 'confirm', 'back', 'tab', 'toggleOn', 'toggleOff', 'open', 'close']);

/** Loud moments push the music down for a while. */
const DUCK: Partial<Record<Cue, number>> = { discovery: 1.4, objective: 2, rank: 2.6, begin: 2.5, warp: 1.8, arrive: 1.5, horizon: 3, failed: 2 };

interface Graph {
  ctx: AudioContext;
  master: GainNode;
  music: GainNode;
  duck: GainNode;
  ambience: GainNode;
  effects: GainNode;
  /** Low-pass over the world (music and ambience): closed while paused. */
  world: BiquadFilterNode;
  musicKit: Kit;
  ambienceKit: Kit;
  effectsKit: Kit;
}

export interface Tension {
  set(value: number): void;
  stop(): void;
}

class SoundEngine {
  private graph: Graph | null = null;
  private scene: Scene | null = null;
  private place: Place = 'none';
  private timer = 0;
  private muffled = false;
  private reactive: Reactive = { proximity: 0, spin: 0 };
  private lastPlayed = new Map<Cue, number>();
  private lastPress = -1;
  /** When the context was last asked to start: a new one reports "suspended" for a moment, and the first sound must not be lost. */
  private wokenAt = -10;
  /** The most recent cues and places asked for, newest last (tests and debugging). */
  readonly history: string[] = [];

  private record(what: string): void {
    this.history.push(what);
    if (this.history.length > 80) this.history.shift();
  }

  /** Call from a user gesture. */
  unlock(): void {
    if (typeof window === 'undefined' || navigator.webdriver) return;
    if (!this.graph) {
      try {
        this.graph = this.build(new AudioContext());
      } catch {
        return; // no audio on this device: the game is simply silent
      }
      this.wokenAt = performance.now() / 1000;
      this.applyLevels();
      progressStore.subscribe((s, prev) => {
        if (s.audio !== prev.audio) this.applyLevels();
      });
      document.addEventListener('visibilitychange', () => {
        if (!this.graph) return;
        if (document.hidden) void this.graph.ctx.suspend();
        else void this.graph.ctx.resume();
      });
    }
    if (this.graph.ctx.state === 'suspended') {
      this.wokenAt = performance.now() / 1000;
      void this.graph.ctx.resume();
    }
    if (!this.scene && this.place !== 'none') this.startScene();
  }

  /** For sounds that run continuously and are steered from outside (the ship in Fly mode). */
  output(): { ctx: AudioContext; effects: AudioNode } | null {
    return this.graph ? { ctx: this.graph.ctx, effects: this.graph.effects } : null;
  }

  private build(ctx: AudioContext): Graph {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 8;
    limiter.connect(ctx.destination);
    const master = ctx.createGain();
    master.connect(limiter);
    const world = ctx.createBiquadFilter();
    world.type = 'lowpass';
    world.frequency.value = 20_000;
    world.connect(master);
    const duck = ctx.createGain();
    duck.connect(world);
    const music = ctx.createGain();
    music.connect(duck);
    const ambience = ctx.createGain();
    ambience.connect(world);
    const effects = ctx.createGain();
    effects.connect(master);
    return { ctx, master, music, duck, ambience, effects, world, musicKit: createKit(ctx, music), ambienceKit: createKit(ctx, ambience), effectsKit: createKit(ctx, effects) };
  }

  private applyLevels(): void {
    const g = this.graph;
    if (!g) return;
    const { audio } = progressStore.getState();
    const now = g.ctx.currentTime;
    g.master.gain.setTargetAtTime(audio.master, now, 0.05);
    g.music.gain.setTargetAtTime(audio.music * 0.9, now, 0.05);
    g.ambience.gain.setTargetAtTime(audio.ambience * 0.8, now, 0.05);
    g.effects.gain.setTargetAtTime(audio.effects, now, 0.05);
  }

  setPlace(place: Place): void {
    if (place === this.place) return;
    this.place = place;
    this.record(`place:${place}`);
    if (this.graph) this.startScene();
  }

  private startScene(): void {
    const g = this.graph;
    if (!g) return;
    this.scene?.stop(g.ctx.currentTime);
    this.scene = null;
    window.clearInterval(this.timer);
    if (this.place === 'none') return;
    const scene = createScene(this.place, g.musicKit, g.ambienceKit, g.ctx.currentTime + 0.05);
    this.scene = scene;
    scene.react(this.reactive);
    const ahead = () => scene.schedule(g.ctx.currentTime + 1.5);
    ahead();
    this.timer = window.setInterval(ahead, 400);
  }

  react(next: Partial<Reactive>): void {
    this.reactive = { ...this.reactive, ...next };
    this.scene?.react(this.reactive);
  }

  setMuffled(on: boolean): void {
    if (on === this.muffled) return;
    this.muffled = on;
    this.record(on ? 'muffle:on' : 'muffle:off');
    if (this.graph) this.graph.world.frequency.setTargetAtTime(on ? 520 : 20_000, this.graph.ctx.currentTime, 0.15);
  }

  play(cue: Cue, options: CueOptions = {}): void {
    const now = typeof performance === 'undefined' ? 0 : performance.now() / 1000;
    const spacing = SPACING[cue] ?? 0.02;
    if (now - (this.lastPlayed.get(cue) ?? -10) < spacing) return;
    if (PRESS.has(cue)) {
      if (now - this.lastPress < 0.07) return;
      this.lastPress = now;
    }
    this.lastPlayed.set(cue, now);
    this.record(cue);
    const g = this.graph;
    if (!g || !this.audible(g.ctx, now)) return;
    const at = g.ctx.currentTime + 0.005;
    playCue(g.effectsKit, cue, at, options);
    const duck = DUCK[cue];
    if (duck) {
      g.duck.gain.cancelScheduledValues(at);
      g.duck.gain.setTargetAtTime(0.35, at, 0.08);
      g.duck.gain.setTargetAtTime(1, at + duck, 0.6);
    }
  }

  /** Whether a sound scheduled now would be heard now (and not pile up to burst out later). */
  private audible(ctx: AudioContext, now: number): boolean {
    if (document.hidden) return false;
    return ctx.state === 'running' || now - this.wokenAt < 1;
  }

  /** A held tone that rises while something is being drawn back (aiming a launch). */
  tension(): Tension {
    this.record('tension');
    const g = this.graph;
    if (!g || !this.audible(g.ctx, performance.now() / 1000)) return { set: () => undefined, stop: () => undefined };
    const osc = g.ctx.createOscillator();
    const second = g.ctx.createOscillator();
    const gain = g.ctx.createGain();
    osc.type = 'triangle';
    second.type = 'sine';
    osc.frequency.value = 110;
    second.frequency.value = 165;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.06, g.ctx.currentTime, 0.1);
    osc.connect(gain);
    second.connect(gain);
    gain.connect(g.effects);
    osc.start();
    second.start();
    return {
      set: (value) => {
        const f = 110 * Math.pow(2, 2.2 * Math.max(0, Math.min(1, value)));
        osc.frequency.setTargetAtTime(f, g.ctx.currentTime, 0.04);
        second.frequency.setTargetAtTime(f * 1.5, g.ctx.currentTime, 0.04);
      },
      stop: () => {
        gain.gain.setTargetAtTime(0, g.ctx.currentTime, 0.04);
        osc.stop(g.ctx.currentTime + 0.3);
        second.stop(g.ctx.currentTime + 0.3);
      },
    };
  }
}

export const sound = new SoundEngine();
