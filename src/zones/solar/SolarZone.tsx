/** The Sol System screen: the chart, its world cards, the clock and the signal. */
import { useEffect, useRef, useState } from 'react';
import { sound } from '../../audio/engine';
import { progressStore, useProgress } from '../../progress/progressStore';
import { PLANET_IDS } from '../../progress/save';
import { HudButtons, ZoneHeader } from '../../shell/Hud';
import { shellStore } from '../../shell/shellStore';
import { formatDuration } from '../../utils/format';
import { BODIES, BODY_ORDER, type BodyId } from './bodies';
import { AU_LIGHT_SECONDS, dateOfJulian, distance, heliocentric, isPlanet, oppositionAngle } from './ephemeris';
import { SolarScene } from './SolarScene';
import { RATE_LABELS, solarStore, useSolar } from './solarStore';

const dateText = (jd: number) => dateOfJulian(jd).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const hours = (h: number) => (Math.abs(h) < 48 ? `${Math.abs(h).toFixed(1)} hours` : `${(Math.abs(h) / 24).toFixed(1)} days`) + (h < 0 ? ', backwards' : '');
const years = (days: number) => (days < 800 ? `${days.toFixed(0)} days` : `${(days / 365.25).toFixed(1)} years`);
const ZERO = { x: 0, y: 0, z: 0 };
/** 5.683e26 → "5.68 × 10²⁶". */
const powerOfTen = (value: number) => {
  const [mantissa, exponent] = value.toExponential(2).split('e+');
  return `${mantissa} × 10${[...exponent!].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]).join('')}`;
};
/** Which label wins when two would overlap: the chosen world, then these in order. */
const LABEL_ORDER: readonly BodyId[] = ['sun', 'earth', 'jupiter', 'saturn', 'mars', 'neptune', 'uranus', 'venus', 'mercury'];

function select(id: BodyId | null): void {
  solarStore.getState().select(id);
}

function sendSignal(to: BodyId): void {
  const { jd, signal } = solarStore.getState();
  if (signal || to === 'earth') return;
  const lightSeconds = distance(heliocentric('earth', jd), isPlanet(to) ? heliocentric(to, jd) : ZERO) * AU_LIGHT_SECONDS;
  solarStore.getState().setSignal({ to, lightSeconds, progress: 0 });
  sound.play('signalSend');
}

function BodyCard({ id }: { id: BodyId }) {
  const day = useSolar((s) => Math.round(s.jd * 4) / 4);
  const signal = useSolar((s) => s.signal);
  const data = BODIES[id];
  const here = isPlanet(id) ? heliocentric(id, day) : ZERO;
  const fromEarth = id === 'earth' ? 0 : distance(here, heliocentric('earth', day));
  const facts: Array<[string, string]> = [];
  if (id !== 'sun') facts.push(['From the Sun', `${Math.hypot(here.x, here.y, here.z).toFixed(2)} au`]);
  if (id !== 'earth') facts.push(['From Earth', `${fromEarth.toFixed(2)} au`], ['Light takes', formatDuration(fromEarth * AU_LIGHT_SECONDS)]);
  facts.push(['Radius', `${Math.round(data.radiusKm).toLocaleString('en-US')} km`], ['Mass', `${powerOfTen(data.massKg)} kg`], ['One turn', hours(data.rotationHours)]);
  if (data.yearDays) facts.push(['One year', years(data.yearDays)]);
  facts.push([id === 'sun' ? 'Surface' : 'Mean temperature', `${data.meanTempC.toLocaleString('en-US')} °C`], ['Tilt', `${data.tiltDeg}°`]);
  if (id === 'mars') facts.push(['From opposition', `${oppositionAngle('mars', day).toFixed(1)}°`]);

  return (
    <aside className="body-card glass" aria-label={data.name} data-testid="body-card">
      <p className="eyebrow">{data.kind}</p>
      <h3>{data.name}</h3>
      <p className="body-blurb">{data.blurb}</p>
      <dl>
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="card-actions">
        {id !== 'earth' ? (
          <button type="button" className="cta" data-testid="send-signal" disabled={signal !== null} onClick={() => sendSignal(id)}>
            {signal ? 'Signal in flight' : 'Send a signal'}
          </button>
        ) : null}
        <button type="button" className="ghost" data-sound="back" data-testid="body-close" onClick={() => select(null)}>
          Whole system
        </button>
      </div>
    </aside>
  );
}

function SignalReadout() {
  const signal = useSolar((s) => s.signal);
  if (!signal) return null;
  return (
    <p className="signal-readout" role="status" data-testid="signal">
      <span className="eyebrow-wide">Signal to {BODIES[signal.to].name}</span>
      <span className="signal-clock">{formatDuration(signal.lightSeconds * signal.progress)}</span>
      <span className="dim">of {formatDuration(signal.lightSeconds)} at the speed of light (shown faster)</span>
    </p>
  );
}

function TimeControls() {
  const paused = useSolar((s) => s.paused);
  const rate = useSolar((s) => s.rate);
  const direction = useSolar((s) => s.direction);
  const scale = useSolar((s) => s.scale);
  const day = useSolar((s) => Math.floor(s.jd + 0.5));
  const run = () => solarStore.getState();
  return (
    <div className="time-row">
      <button type="button" className="ghost icon" aria-label={direction === 1 ? 'Run time backwards' : 'Run time forwards'} aria-pressed={direction === -1} data-testid="time-reverse" onClick={() => run().setDirection(direction === 1 ? -1 : 1)}>
        ◂◂
      </button>
      <button type="button" className="ghost icon" aria-label={paused ? 'Run time' : 'Stop time'} data-testid="time-play" onClick={() => run().togglePaused()}>
        {paused ? '▸' : '❚❚'}
      </button>
      <div className="rates" role="radiogroup" aria-label="Speed of time">
        {RATE_LABELS.map((label, i) => (
          <button
            key={label}
            type="button"
            role="radio"
            data-sound="none"
            aria-checked={!paused && rate === i}
            onClick={() => {
              run().setRate(i);
              sound.play('timeRate', { pitch: i / (RATE_LABELS.length - 1) });
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="date" data-testid="solar-date">
        {dateText(day)}
      </p>
      <button type="button" className="ghost" data-testid="time-today" onClick={() => run().today()}>
        Today
      </button>
      <div className="rates" role="radiogroup" aria-label="Scale">
        <button type="button" role="radio" aria-checked={scale === 'readable'} onClick={() => run().setScale('readable')}>
          Readable
        </button>
        <button type="button" role="radio" aria-checked={scale === 'true'} data-testid="scale-true" onClick={() => run().setScale('true')}>
          True distances
        </button>
      </div>
    </div>
  );
}

export default function SolarZone() {
  const stage = useRef<HTMLDivElement>(null);
  const labels = useRef(new Map<BodyId, HTMLButtonElement>());
  const scene = useRef<SolarScene | null>(null);
  const [failed, setFailed] = useState(false);
  const selected = useSolar((s) => s.selected);
  const visited = useProgress((s) => s.visitedPlanets);
  const scale = useSolar((s) => s.scale);

  useEffect(() => {
    if (!stage.current) return;
    try {
      scene.current = new SolarScene(stage.current, {
        onFrame: (frame) => {
          const chosen = solarStore.getState().selected;
          const placed: Array<{ x: number; y: number; half: number }> = [];
          for (const id of chosen ? [chosen, ...LABEL_ORDER.filter((b) => b !== chosen)] : LABEL_ORDER) {
            const label = frame.find((l) => l.id === id)!;
            const el = labels.current.get(id);
            if (!el) continue;
            const y = label.y + Math.min(label.radius, 140);
            const half = BODIES[id].name.length * 4.6 + 4;
            // a label that would sit on one already placed is left out; zooming in brings it back
            const free = label.visible && !placed.some((p) => Math.abs(p.x - label.x) < p.half + half && Math.abs(p.y - y) < 14);
            if (free) placed.push({ x: label.x, y, half });
            el.style.transform = `translate(${label.x.toFixed(1)}px, ${y.toFixed(1)}px)`;
            el.style.visibility = free ? 'visible' : 'hidden';
          }
        },
        onLap: (id, pan) => sound.play('orbitChime', { pitch: BODIES[id].note, pan }),
        onSignalArrived: () => {
          sound.play('signalArrive');
          progressStore.getState().complete('sol-signal');
        },
      });
    } catch (error) {
      console.warn('[singularity] the Sol System chart cannot start', error);
      setFailed(true);
    }
    // opposition counts only once the player has moved time themselves
    const off = solarStore.subscribe((s, prev) => {
      if (s.jd !== prev.jd && oppositionAngle('mars', s.jd) < 1.5) progressStore.getState().complete('sol-opposition');
    });
    return () => {
      off();
      scene.current?.dispose();
      scene.current = null;
      solarStore.setState({ paused: true, signal: null, selected: null });
    };
  }, []);

  // flying to a world: its note, the rush, and it counts as visited
  useEffect(
    () =>
      solarStore.subscribe((s, prev) => {
        if (s.selected === prev.selected) return;
        if (!s.selected) {
          sound.play('camera');
          return;
        }
        sound.play('flyTo');
        sound.play('world', { pitch: BODIES[s.selected].note });
        if (isPlanet(s.selected)) progressStore.getState().visitPlanet(s.selected);
      }),
    [],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || shellStore.getState().overlay) return;
      const onControl = e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement;
      if (e.key === ' ' && !onControl) {
        e.preventDefault();
        solarStore.getState().togglePaused();
        sound.play(solarStore.getState().paused ? 'toggleOff' : 'toggleOn');
      } else if (e.key >= '0' && e.key <= '8') select(BODY_ORDER[Number(e.key)]!);
      else if (e.key === 'r' || e.key === 'R') {
        select(null);
        scene.current?.overviewNow();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <main className="zone solar-zone" data-testid="solar-zone">
      <div ref={stage} className="zone-stage" />
      <div className="world-labels">
        {BODY_ORDER.map((id) => (
          <button
            key={id}
            ref={(el) => {
              if (el) labels.current.set(id, el);
              else labels.current.delete(id);
            }}
            type="button"
            tabIndex={-1}
            data-sound="none"
            className={`world-label${selected === id ? ' is-selected' : ''}`}
            onClick={() => select(id)}
          >
            {BODIES[id].name}
          </button>
        ))}
      </div>
      <ZoneHeader zone="solar" />
      <HudButtons />
      {selected ? <BodyCard id={selected} /> : null}
      <SignalReadout />
      {failed ? <p className="zone-failed">This chart needs WebGL 2, which is not available here.</p> : null}
      <div className="dock glass">
        <div className="world-row" role="group" aria-label="Worlds">
          {BODY_ORDER.map((id, i) => (
            <button key={id} type="button" data-sound="none" data-testid={`world-${id}`} aria-pressed={selected === id} className={isPlanet(id) && visited.includes(id) ? 'is-visited' : ''} title={`${BODIES[id].name} (${i})`} onClick={() => select(id)}>
              {BODIES[id].name}
            </button>
          ))}
        </div>
        <TimeControls />
        <p className="dock-note">
          {scale === 'true' ? 'Distances are true to scale; the worlds are far too small to see until you fly to one.' : 'Distances are compressed and worlds drawn large. Surfaces and spin are illustrations.'} · {visited.length}/{PLANET_IDS.length} visited
        </p>
      </div>
    </main>
  );
}
