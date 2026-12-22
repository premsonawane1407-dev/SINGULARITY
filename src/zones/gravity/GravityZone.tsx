/** The Gravity Lab screen: the sandbox, what to launch, ready-made arrangements and the clock. */
import { useEffect, useRef, useState } from 'react';
import { sound, type Tension } from '../../audio/engine';
import { progressStore } from '../../progress/progressStore';
import { HudButtons, ZoneHeader } from '../../shell/Hud';
import { shellStore } from '../../shell/shellStore';
import { GravityScene, type GravityStats } from './GravityScene';
import { KINDS, type Kind } from './nbody';
import { PRESETS, type PresetId } from './presets';

const KIND_ORDER: readonly Kind[] = ['probe', 'planet', 'giant', 'star'];
const SPEEDS = [0.5, 1, 2, 4] as const;
const PITCH: Record<Kind, number> = { probe: 659.25, planet: 440, giant: 329.63, star: 220 };
/** A pentatonic scale: the closer the orbit, the higher its note. */
const NOTES = [220, 246.94, 277.18, 329.63, 369.99, 440, 493.88, 554.37, 659.25, 739.99, 880];
const noteFor = (distance: number) => NOTES[Math.round(Math.min(1, Math.max(0, Math.log(600 / distance) / Math.log(600 / 50))) * (NOTES.length - 1))]!;

declare global {
  interface Window {
    /** Exposed only with `?debug`, for the browser tests. */
    __SINGULARITY_GRAVITY__?: GravityScene;
  }
}

export default function GravityZone() {
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<GravityScene | null>(null);
  const tension = useRef<Tension | null>(null);
  const [kind, setKind] = useState<Kind>('planet');
  const [presetId, setPreset] = useState<PresetId>('sol');
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [trails, setTrails] = useState(true);
  const [factor, setFactor] = useState(1);
  const [stats, setStats] = useState<GravityStats>({ bodies: 3, energy: 0, drift: 0, time: 0 });

  useEffect(() => {
    if (!stage.current) return;
    const created = new GravityScene(stage.current, {
      onStats: setStats,
      onHappening: (h, pan) => {
        if (h.type === 'lap') sound.play('periapsis', { pitch: noteFor(h.distance), pan });
        else if (h.type === 'escaped') sound.play('escape', { pan });
        else progressStore.getState().complete(h.id);
      },
      onImpact: (level, pan) => sound.play('impact', { level, pan }),
      onLaunch: (launched, pan) => {
        sound.play('launch', { pitch: PITCH[launched], pan });
        progressStore.getState().discover('orbits');
      },
      onAim: (strength) => {
        if (strength === null) {
          tension.current?.stop();
          tension.current = null;
        } else {
          tension.current ??= sound.tension();
          tension.current.set(strength);
        }
      },
    });
    scene.current = created;
    if (new URLSearchParams(window.location.search).has('debug')) window.__SINGULARITY_GRAVITY__ = created;
    return () => {
      created.dispose();
      scene.current = null;
      delete window.__SINGULARITY_GRAVITY__;
    };
  }, []);

  useEffect(() => {
    const s = scene.current;
    if (!s) return;
    s.kind = kind;
    s.paused = paused;
    s.speed = speed;
    s.showTrails = trails;
  }, [kind, paused, speed, trails]);

  const load = (id: PresetId) => {
    scene.current?.load(id);
    setPreset(id);
    setPaused(false);
    sound.play('materialise');
  };
  const clear = () => {
    scene.current?.clear();
    sound.play('vanish');
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || shellStore.getState().overlay) return;
      const onControl = e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement;
      const k = KIND_ORDER[Number(e.key) - 1];
      if (e.key === ' ' && !onControl) {
        e.preventDefault();
        setPaused((p) => {
          sound.play(p ? 'toggleOn' : 'toggleOff');
          return !p;
        });
      } else if (k) {
        setKind(k);
        sound.play('select');
      } else if (e.key === 'r' || e.key === 'R') load(presetId);
      else if (e.key === 'c' || e.key === 'C') clear();
      else if (e.key === 't' || e.key === 'T') setTrails((t) => !t);
      else if (e.key === '+' || e.key === '=') scene.current?.zoomBy(1.2);
      else if (e.key === '-') scene.current?.zoomBy(1 / 1.2);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const current = PRESETS.find((p) => p.id === presetId)!;
  return (
    <main className="zone gravity-zone" data-testid="gravity-zone">
      <div ref={stage} className="zone-stage" />
      <ZoneHeader zone="gravity" />
      <HudButtons />
      <aside className="lab-readout" aria-label="Readings" data-testid="lab-readout">
        <span>
          {stats.bodies} {stats.bodies === 1 ? 'body' : 'bodies'}
        </span>
        <span>t = {stats.time.toFixed(0)} s</span>
        <span title="How well the total energy is conserved since the last change: the error of the method">energy drift {(Math.abs(stats.drift) * 100).toFixed(3)} %</span>
      </aside>
      <div className="dock glass">
        <p className="dock-note" data-testid="lab-hint">
          {current.hint}
        </p>
        <div className="dock-row">
          <div className="rates" role="radiogroup" aria-label="What to launch">
            {KIND_ORDER.map((k, i) => (
              <button key={k} type="button" role="radio" data-testid={`kind-${k}`} aria-checked={kind === k} title={`${KINDS[k].name} (${i + 1})`} onClick={() => setKind(k)}>
                {KINDS[k].name}
              </button>
            ))}
          </div>
          <div className="rates" role="group" aria-label="Arrangements">
            {PRESETS.map((p) => (
              <button key={p.id} type="button" data-sound="none" data-testid={`preset-${p.id}`} aria-pressed={presetId === p.id} onClick={() => load(p.id)}>
                {p.name}
              </button>
            ))}
          </div>
        </div>
        <div className="dock-row">
          <button type="button" className="ghost icon" aria-label={paused ? 'Run time' : 'Stop time'} data-testid="lab-pause" onClick={() => setPaused((p) => !p)}>
            {paused ? '▸' : '❚❚'}
          </button>
          <div className="rates" role="radiogroup" aria-label="Speed of time">
            {SPEEDS.map((s) => (
              <button key={s} type="button" role="radio" data-sound="none" aria-checked={speed === s} onClick={() => (setSpeed(s), sound.play('timeRate', { pitch: SPEEDS.indexOf(s) / (SPEEDS.length - 1) }))}>
                {s}×
              </button>
            ))}
          </div>
          <label className="launch-speed">
            <span>{factor.toFixed(2)} × circular</span>
            <input type="range" className="slider" min={0.4} max={1.7} step={0.01} value={factor} aria-label="Launch speed, as a multiple of the speed of a circular orbit" style={{ ['--fill' as string]: `${((factor - 0.4) / 1.3) * 100}%` }} onChange={(e) => setFactor(Number(e.target.value))} />
          </label>
          <button type="button" className="cta" data-sound="none" data-testid="lab-launch" onClick={() => scene.current?.launchFromControls(factor)}>
            Launch
          </button>
          <button type="button" className="ghost" aria-pressed={trails} onClick={() => setTrails((t) => !t)}>
            Trails
          </button>
          <button type="button" className="ghost" data-sound="none" data-testid="lab-clear" onClick={clear}>
            Clear
          </button>
        </div>
      </div>
    </main>
  );
}
