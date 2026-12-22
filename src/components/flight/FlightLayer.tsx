import { useState } from 'react';
import { useSimulationController } from '../../app/providers/SimulationProvider';
import { MISSIONS, MISSION_ORDER, type MissionId } from '../../game/missions';
import { TOUR } from '../../game/landmarks';
import { useFlightStore, type FlightMarker } from '../../stores/flightStore';
import { useSimulationStore } from '../../stores/simulationStore';
import { formatDuration, formatLength } from '../../utils/format';

/** G M☉ / c³ in seconds: one M of time for a hole of one solar mass. */
const SECONDS_PER_SOLAR_M = 4.925490947e-6;
/** G M☉ / c² in metres. */
const METRES_PER_SOLAR_M = 1476.625;

const KEYS: ReadonlyArray<readonly [string, string]> = [
  ['W S', 'thrust forward / back'],
  ['A D', 'left / right'],
  ['Space C', 'up / down'],
  ['Shift', 'afterburner'],
  ['X', 'brake'],
  ['Q E', 'roll'],
  ['Mouse', 'look (click to capture)'],
  ['T', 'face the hole'],
  ['G', 'face your velocity'],
  ['V', 'cockpit / chase view'],
  ['P', 'pause'],
  ['M', 'sound'],
  ['I', 'hint'],
  ['Esc', 'back'],
];

/** The Fly mode: a menu to choose a mission, then the cockpit. */
export function FlightLayer() {
  const phase = useFlightStore((s) => s.phase);
  return phase === 'menu' ? <FlightMenu /> : <FlightHud />;
}

// ── menu ──────────────────────────────────────────────────────────────────────────────────────────────────

type Choice = MissionId | 'tour';

function FlightMenu() {
  const controller = useSimulationController();
  const selected = useFlightStore((s) => s.missionId);
  const setMission = useFlightStore((s) => s.setMission);
  const isTour = selected === 'tour';
  const def = isTour ? null : MISSIONS[selected];
  const world = isTour ? TOUR.world : def!.world;
  const choices: ReadonlyArray<{ id: Choice; title: string; tagline: string }> = [
    { id: 'tour', title: TOUR.title, tagline: 'A cinematic fall, with commentary. Watch, or take the controls.' },
    ...MISSION_ORDER.map((id) => ({ id, title: MISSIONS[id].title, tagline: MISSIONS[id].tagline })),
  ];

  return (
    <section className="panel fl-menu" aria-label="Choose a flight" data-testid="flight-menu">
      <p className="eyebrow">First person</p>
      <h2 className="fl-title">Fly</h2>
      <p className="fl-lede">You are a ship, not a camera. Fall, fire the engine, and see what speed and gravity do to the sky.</p>
      <div className="fl-menu-body">
        <ul className="fl-missions" role="listbox" aria-label="Missions">
          {choices.map((c) => (
            <li key={c.id}>
              <button type="button" role="option" aria-selected={selected === c.id} className={`fl-mission-row${selected === c.id ? ' is-on' : ''}`} onClick={() => setMission(c.id)} data-testid={`flight-choice-${c.id}`}>
                <span className="fl-mission-name">{c.title}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="fl-detail">
          <h3>{isTour ? TOUR.title : def!.title}</h3>
          <p className="fl-tag">{isTour ? 'A cinematic fall with commentary. No engine, no objective.' : def!.tagline}</p>
          {isTour ? (
            <p className="fl-brief">A ship falls from 60 M past a spinning hole. Landmarks are named as you pass them. Press any thrust key to take the controls.</p>
          ) : (
            def!.brief.map((b) => (
              <p className="fl-brief" key={b}>
                {b}
              </p>
            ))
          )}
          <p className="fl-facts mono">
            spin a = {world.spin} · {world.massSolar >= 1e4 ? `${(world.massSolar / 1e6).toFixed(1)} million` : world.massSolar} solar masses{isTour ? '' : ` · tank ${def!.fuel} rapidity`}
          </p>
          <button type="button" className="exp-button exp-primary fl-start" onClick={() => controller?.flight.begin(selected)} data-testid="flight-start">
            {isTour ? 'Watch the descent' : 'Start'}
          </button>
        </div>
      </div>
      <ul className="fl-keys-list" aria-label="Controls">
        {KEYS.slice(0, 9).map(([k, d]) => (
          <li key={k}>
            <kbd>{k}</kbd> {d}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── cockpit ───────────────────────────────────────────────────────────────────────────────────────────────

function Marker({ m, className, label }: { m: FlightMarker; className: string; label: string }) {
  if (!m.front || Math.abs(m.x) > 1.12 || Math.abs(m.y) > 1.12) return null;
  return <span className={`fl-marker ${className}`} style={{ left: `${((m.x + 1) / 2) * 100}%`, top: `${((1 - m.y) / 2) * 100}%` }} role="img" aria-label={label} />;
}

/** Touch controls: a phone has no keyboard, so the pilot's keys get buttons (shown for coarse pointers only). Drag the picture to look. */
const TOUCH_BUTTONS: ReadonlyArray<readonly [id: string, label: string, code: string]> = [
  ['up', 'Up', 'Space'],
  ['thrust', 'Thrust', 'KeyW'],
  ['boost', 'Boost', 'ShiftLeft'],
  ['down', 'Down', 'KeyC'],
  ['reverse', 'Back', 'KeyS'],
  ['brake', 'Brake', 'KeyX'],
  ['face-hole', 'Hole', 'KeyT'],
  ['face-velocity', 'Path', 'KeyG'],
];

function TouchPad() {
  const controller = useSimulationController();
  const [coarse] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true);
  if (!coarse) return null;
  const press = (code: string, down: boolean) => controller?.flight.setKey(code, down);
  return (
    <div className="fl-touch" role="group" aria-label="Flight controls">
      {TOUCH_BUTTONS.map(([id, label, code]) => (
        <button
          key={id}
          type="button"
          className="fl-touch-button"
          aria-label={label}
          data-testid={`flight-touch-${id}`}
          onPointerDown={(e) => {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // A pointer the browser no longer tracks cannot be captured. The button must still work.
            }
            press(code, true);
          }}
          onPointerUp={() => press(code, false)}
          onPointerCancel={() => press(code, false)}
          onLostPointerCapture={() => press(code, false)}
          onContextMenu={(e) => e.preventDefault()}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function FlightHud() {
  const controller = useSimulationController();
  const phase = useFlightStore((s) => s.phase);
  const readouts = useFlightStore((s) => s.readouts);
  const mission = useFlightStore((s) => s.mission);
  const caption = useFlightStore((s) => s.caption);
  const markers = useFlightStore((s) => s.markers);
  const autopilot = useFlightStore((s) => s.autopilot);
  const missionId = useFlightStore((s) => s.missionId);
  const tracking = useFlightStore((s) => s.tracking);
  const thrusting = useFlightStore((s) => s.thrusting);
  const soundOn = useFlightStore((s) => s.soundOn);
  const paused = useFlightStore((s) => s.paused);
  const fade = useFlightStore((s) => s.fade);
  const hintIndex = useFlightStore((s) => s.hintIndex);
  const massSolar = useSimulationStore((s) => s.params.massSolar);
  const view = useFlightStore((s) => s.view);
  const def = missionId === 'tour' ? null : MISSIONS[missionId];
  const secondsPerM = SECONDS_PER_SOLAR_M * massSolar;
  const r = readouts;
  const hint = def && hintIndex >= 0 ? def.hints[hintIndex] : null;
  const lowFuel = r !== null && r.fuel < 0.15;
  const tideWarn = r !== null && r.tideG > 20;

  return (
    <div className={`fl-hud view-${view}${autopilot ? ' is-cinema' : ''}`} data-testid="flight-hud" data-phase={phase}>
      <div className="fl-bar fl-bar-top" aria-hidden="true" />
      <div className="fl-bar fl-bar-bottom" aria-hidden="true" />

      <div className="fl-reticle" aria-hidden="true">
        <span className="fl-cross" />
        <Marker m={markers.prograde} className="is-prograde" label="Direction of travel" />
        <Marker m={markers.retrograde} className="is-retrograde" label="Opposite to travel" />
        <Marker m={markers.hole} className="is-hole" label="Black hole" />
      </div>


      {!autopilot && def ? (
        <section className="panel fl-mission" aria-label="Mission">
          <p className="eyebrow">{def.title}</p>
          <p className="fl-objective" aria-live="polite" data-testid="flight-objective">
            {mission?.objective ?? def.tagline}
          </p>
          <div className="fl-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((mission?.progress ?? 0) * 100)} aria-label="Mission progress">
            <span style={{ width: `${Math.round((mission?.progress ?? 0) * 100)}%` }} />
          </div>
          {hint ? <p className="fl-hint">{hint}</p> : null}
        </section>
      ) : null}

      <div className="fl-corner">
        <button type="button" className="chip chip-button" onClick={() => controller?.flight.togglePause()} aria-pressed={paused} data-testid="flight-pause">
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button type="button" className="chip chip-button" onClick={() => controller?.flight.setSound(!soundOn)} aria-pressed={soundOn} data-testid="flight-sound">
          Sound {soundOn ? 'on' : 'off'}
        </button>
        {def && def.hints.length > 0 && !autopilot ? (
          <button type="button" className="chip chip-button" onClick={() => controller?.flight.showHint()} data-testid="flight-hint">
            Hint
          </button>
        ) : null}
        <button type="button" className="chip chip-button" onClick={() => controller?.flight.toggleView()} title="Switch between the pilot's seat and a camera behind the shuttle (V)" data-testid="flight-view">
          {view === 'cockpit' ? 'Chase view' : 'Cockpit view'}
        </button>
        <button type="button" className="chip chip-button" onClick={() => controller?.flight.end()} data-testid="flight-exit">
          Exit
        </button>
      </div>

      {caption ? (
        <div className="fl-caption" role="status" aria-live="polite" key={caption.id} data-testid="flight-caption">
          {caption.title ? <strong>{caption.title}</strong> : null}
          <span>{caption.text}</span>
        </div>
      ) : null}

      {autopilot ? (
        <button type="button" className="exp-button exp-primary fl-take" onClick={() => controller?.flight.takeControls()} data-testid="flight-take">
          Take the controls
        </button>
      ) : null}

      {r ? (
        <div className="fl-cluster panel" role="group" aria-label="Instruments" data-testid="flight-instruments">
          <div className="fl-cell">
            <span className="fl-label">Distance</span>
            <span className="fl-value" data-testid="flight-r">
              {r.r.toFixed(r.r < 10 ? 2 : 1)} M
            </span>
            <span className="fl-sub">{formatLength(r.r * METRES_PER_SOLAR_M * massSolar)}</span>
          </div>
          <div className="fl-cell">
            <span className="fl-label">Speed</span>
            <span className="fl-value" data-testid="flight-speed">
              {r.speed.toFixed(r.speed < 0.995 ? 3 : 5)} c
            </span>
            <span className="fl-sub">γ = {r.gamma.toFixed(r.gamma < 10 ? 2 : 1)}</span>
          </div>
          <div className="fl-cell">
            <span className="fl-label">Time</span>
            <span className="fl-value" data-testid="flight-dilation">
              ×{r.dilation.toFixed(r.dilation < 10 ? 2 : 1)}
            </span>
            <span className="fl-sub">
              {formatDuration(r.tau * secondsPerM)} aboard · {formatDuration(r.t * secondsPerM)} out
            </span>
          </div>
          <div className={`fl-cell${tideWarn ? ' is-warn' : ''}`}>
            <span className="fl-label">Tide</span>
            <span className="fl-value">{r.tideG < 0.01 ? '< 0.01' : r.tideG < 100 ? r.tideG.toFixed(1) : Math.round(r.tideG)} g</span>
            <span className="fl-sub">across 2 m</span>
          </div>
          <div className={`fl-cell fl-fuel${lowFuel ? ' is-warn' : ''}`}>
            <span className="fl-label">Fuel{thrusting ? ' · burning' : ''}</span>
            <span className="fl-meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(r.fuel * 100)} aria-label="Fuel">
              <span style={{ width: `${Math.round(r.fuel * 100)}%` }} />
            </span>
            <span className="fl-sub">{tracking === 'hole' ? 'facing the hole' : tracking === 'prograde' ? 'facing your velocity' : 'free look'}</span>
          </div>
        </div>
      ) : null}

      {!autopilot ? <TouchPad /> : null}

      <ul className="fl-keys" aria-label="Controls">
        {KEYS.slice(0, 6).map(([k, d]) => (
          <li key={k}>
            <kbd>{k}</kbd> {d}
          </li>
        ))}
      </ul>

      <div className="fl-fade" style={{ opacity: fade }} aria-hidden="true" />
      {phase === 'ended' ? <FlightResult /> : null}
    </div>
  );
}

function FlightResult() {
  const controller = useSimulationController();
  const mission = useFlightStore((s) => s.mission);
  const readouts = useFlightStore((s) => s.readouts);
  const autopilot = useFlightStore((s) => s.autopilot);
  const patch = useFlightStore((s) => s.patch);
  const ok = mission?.status === 'complete';
  const title = autopilot
    ? readouts?.status === 'horizon'
      ? 'You crossed the horizon'
      : 'The descent is over'
    : ok
      ? 'Mission complete'
      : (mission?.objective ?? 'The flight is over');
  return (
    <section className={`panel fl-result${ok ? ' is-ok' : ''}`} role="dialog" aria-label="Result" data-testid="flight-result">
      <p className="eyebrow">{ok ? 'Complete' : 'Over'}</p>
      <h2 className="fl-title">{title}</h2>
      <p className="fl-brief">{mission?.summary ?? 'Take the controls to keep flying, or choose another flight.'}</p>
      {mission?.score !== null && mission?.score !== undefined ? (
        <p className="fl-score mono" data-testid="flight-score">
          Score {mission.score}
        </p>
      ) : null}
      <div className="exp-actions">
        <button type="button" className="exp-button exp-primary" onClick={() => controller?.flight.restart()} data-testid="flight-retry">
          Fly again
        </button>
        {ok || (autopilot && readouts?.status === 'flying') ? (
          <button type="button" className="exp-button" onClick={() => (autopilot ? controller?.flight.takeControls() : patch({ phase: 'flying' }))} data-testid="flight-continue">
            Keep flying
          </button>
        ) : null}
        <button type="button" className="exp-button" onClick={() => controller?.flight.end()} data-testid="flight-menu-back">
          Missions
        </button>
      </div>
    </section>
  );
}
