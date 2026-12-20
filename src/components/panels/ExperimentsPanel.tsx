import { useState } from 'react';
import { useSimulationController } from '../../app/providers/SimulationProvider';
import {
  EXPERIMENT_LIMITS,
  EXPERIMENT_PRESETS,
  STAR_MASS_SOLAR,
  minLaunchRadius,
  referenceSpeed,
  type BodyReadout,
  type ExperimentModel,
  type ObjectKind,
} from '../../physics/particles/experiment';
import { SOLAR_RADIUS_M, starRadiusInM, tidalRadius } from '../../physics/particles/tidal';
import { useExperimentStore } from '../../stores/experimentStore';
import { useSimulationStore } from '../../stores/simulationStore';
import { uiStore } from '../../stores/uiStore';
import { Segmented, Slider, Tabs } from '../controls/Controls';

type ExperimentsTab = 'launch' | 'bodies' | 'about';

const TABS: ReadonlyArray<{ value: ExperimentsTab; label: string }> = [
  { value: 'launch', label: 'Launch' },
  { value: 'bodies', label: 'Bodies' },
  { value: 'about', label: 'About' },
];

const KIND_OPTIONS: ReadonlyArray<{ value: ObjectKind; label: string; title: string }> = [
  { value: 'photon', label: 'Light', title: 'A photon: moves at the speed of light along a null geodesic' },
  { value: 'probe', label: 'Probe', title: 'A small mass: a point that follows a timelike geodesic' },
  { value: 'star', label: 'Star', title: 'A Sun-like star: follows the same geodesic, but the tides can tear it apart' },
];

const MODEL_OPTIONS: ReadonlyArray<{ value: ExperimentModel; label: string; title: string }> = [
  { value: 'geodesic', label: 'Full geodesic', title: 'Exact motion in Kerr spacetime (spin, frame dragging, time dilation)' },
  { value: 'simplified', label: 'Simplified', title: 'Newtonian gravity in the Paczyński–Wiita potential' },
];

const MODEL_NOTES: Record<ExperimentModel, string> = {
  geodesic: 'Exact geodesics of the hole you see: spin, frame dragging, time dilation.',
  simplified: 'Newtonian + Paczyński–Wiita potential: right ISCO, but no spin, no time dilation, light bent by half.',
};

const STATUS_TEXT: Record<BodyReadout['status'], string> = {
  flying: 'in flight',
  captured: 'captured',
  escaped: 'escaped',
  beyond: 'far away',
  disrupted: 'torn apart',
};

const KIND_LABEL: Record<ObjectKind, string> = { photon: 'Light', probe: 'Probe', star: 'Star' };

const lin = (value: number, min: number, max: number) => (value - min) / (max - min);
const unlin = (position: number, min: number, max: number) => min + position * (max - min);

function headingWord(h: number): string {
  if (Math.abs(h) < 20) return 'with the rotation';
  if (Math.abs(h) > 160) return 'against it';
  if (h > 70 && h < 110) return 'outward';
  if (h < -70 && h > -110) return 'inward';
  return h > 0 ? 'outward-ish' : 'inward-ish';
}

function fmt(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return '—';
  return x.toFixed(digits);
}

function fmtG(g: number | null): string {
  if (g === null || !Number.isFinite(g)) return '—';
  if (g < 0.01) return '< 0.01 g';
  if (g < 1000) return `${g.toFixed(g < 10 ? 2 : 0)} g`;
  return `${g.toExponential(1)} g`;
}

/**
 * Experiments mode: launch light, probes and stars next to the black hole and watch them being bent, captured, escaping or torn apart.
 * Three tabs so that nothing needs scrolling: Launch (the launcher), Bodies (live readouts), About (what is exact and what is not).
 */
export function ExperimentsPanel() {
  const controller = useSimulationController();
  const [tab, setTab] = useState<ExperimentsTab>('launch');
  const draft = useExperimentStore((s) => s.draft);
  const setDraft = useExperimentStore((s) => s.setDraft);
  const starRadius = useExperimentStore((s) => s.starRadiusSolar);
  const setStarRadius = useExperimentStore((s) => s.setStarRadius);
  const problem = useExperimentStore((s) => s.problem);
  const readouts = useExperimentStore((s) => s.readouts);
  const selectedId = useExperimentStore((s) => s.selectedId);
  const select = useExperimentStore((s) => s.select);
  const spin = useSimulationStore((s) => s.params.spin);
  const massSolar = useSimulationStore((s) => s.params.massSolar);

  const tidalRadiusM = tidalRadius(massSolar, STAR_MASS_SOLAR, starRadius);
  const starRadiusM = starRadiusInM(massSolar, starRadius);
  const matter = draft.kind !== 'photon';
  const rMin = minLaunchRadius(draft.model, spin);
  const refSpeed = referenceSpeed(draft.radius, spin, draft.model);
  const vOfDraft = Math.min(draft.model === 'simplified' ? 2 : 0.999, draft.speed * refSpeed);
  const world = { spin, massSolar, starRadiusSolar: starRadius };

  const launch = () => {
    if (!controller) return;
    const result = controller.launchExperiment(draft);
    if (result.ok) {
      select(result.id);
      // the next body starts a little round the hole, so that bodies launched in a row do not sit on one another
      setDraft({ phase: draft.phase + 47 });
    } else {
      uiStore.getState().showNotice(result.message);
    }
  };

  const applyPreset = (id: string) => {
    const p = EXPERIMENT_PRESETS.find((x) => x.id === id);
    if (!p) return;
    const spec = p.spec(world);
    setDraft({ ...spec, model: draft.model, phase: draft.phase });
  };

  const shown = readouts.slice(-6);
  const selected = readouts.find((r) => r.id === selectedId) ?? readouts[readouts.length - 1];

  return (
    <aside className="panel panel-right experiments-panel" aria-label="Experiments" data-testid="experiments-panel">
      <Tabs<ExperimentsTab> label="Experiment sections" idPrefix="exp" tabs={TABS} value={tab} onChange={setTab} />
      <div role="tabpanel" id="exp-panel" aria-labelledby={`exp-tab-${tab}`}>
        {tab === 'launch' ? (
          <div className="exp-launch">
            <Segmented<ObjectKind> label="What to launch" options={KIND_OPTIONS} value={draft.kind} onChange={(kind) => setDraft({ kind })} />
            <div className="exp-gap" />
            <Segmented<ExperimentModel> label="Physics model" options={MODEL_OPTIONS} value={draft.model} onChange={(model) => setDraft({ model })} />
            <p className="exp-note" data-testid="exp-model-note">
              <strong>{draft.model === 'geodesic' ? 'Exact.' : 'Approximate.'}</strong> {MODEL_NOTES[draft.model]}
            </p>

            <div className="control">
              <div className="control-head">
                <label htmlFor="exp-preset">Example</label>
              </div>
              <select
                id="exp-preset"
                className="select"
                value=""
                onChange={(e) => applyPreset(e.currentTarget.value)}
                aria-label="Load an example launch"
                data-testid="exp-preset"
              >
                <option value="" disabled>
                  Choose an example…
                </option>
                {EXPERIMENT_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <Slider
              id="exp-radius"
              label="Start distance"
              position={lin(draft.radius, rMin, EXPERIMENT_LIMITS.radius.max)}
              onPosition={(p) => setDraft({ radius: Math.round(unlin(p, rMin, EXPERIMENT_LIMITS.radius.max) * 20) / 20 })}
              valueText={`${fmt(draft.radius, 1)} M`}
            />
            {matter ? (
              <Slider
                id="exp-speed"
                label="Speed (× circular orbit)"
                position={lin(draft.speed, EXPERIMENT_LIMITS.speed.min, EXPERIMENT_LIMITS.speed.max)}
                onPosition={(p) => setDraft({ speed: Math.round(unlin(p, EXPERIMENT_LIMITS.speed.min, EXPERIMENT_LIMITS.speed.max) * 100) / 100 })}
                valueText={`${fmt(draft.speed, 2)}× · ${fmt(vOfDraft, 2)} c`}
              />
            ) : null}
            <Slider
              id="exp-heading"
              label="Direction"
              position={lin(draft.heading, -180, 180)}
              onPosition={(p) => setDraft({ heading: Math.round(unlin(p, -180, 180)) })}
              valueText={`${Math.round(draft.heading)}° ${headingWord(draft.heading)}`}
            />
            <Slider
              id="exp-tilt"
              label="Tilt out of the disk plane"
              position={lin(draft.tilt, -90, 90)}
              onPosition={(p) => setDraft({ tilt: Math.round(unlin(p, -90, 90)) })}
              valueText={`${Math.round(draft.tilt)}°`}
            />
            {draft.kind === 'star' ? (
              <Slider
                id="exp-star"
                label="Star radius"
                position={lin(Math.log(starRadius), Math.log(EXPERIMENT_LIMITS.starRadiusSolar.min), Math.log(EXPERIMENT_LIMITS.starRadiusSolar.max))}
                onPosition={(p) =>
                  setStarRadius(
                    Math.round(Math.exp(unlin(p, Math.log(EXPERIMENT_LIMITS.starRadiusSolar.min), Math.log(EXPERIMENT_LIMITS.starRadiusSolar.max))) * 10) / 10,
                  )
                }
                valueText={`${fmt(starRadius, 1)} R☉ · ${fmt(starRadiusM, 2)} M`}
              />
            ) : null}
            {draft.kind === 'star' ? (
              <p className="exp-note" data-testid="exp-tidal">
                Torn apart inside ≈ {fmt(tidalRadiusM, 1)} M{tidalRadiusM < 2 ? ' (inside the horizon: swallowed whole)' : ''}
              </p>
            ) : null}

            <div className="exp-actions">
              <button type="button" className="exp-button exp-primary" onClick={launch} disabled={!controller} data-testid="exp-launch">
                Launch
              </button>
              <button type="button" className="exp-button" onClick={() => controller?.clearExperiments()} disabled={!controller || readouts.length === 0} data-testid="exp-clear">
                Clear
              </button>
            </div>
            {problem ? (
              <p className="exp-note exp-problem" role="alert">
                {problem}
              </p>
            ) : null}
          </div>
        ) : tab === 'bodies' ? (
          <div className="exp-bodies">
            {readouts.length === 0 ? (
              <p className="exp-note">Nothing launched yet. Set up a launch on the first tab and press Launch.</p>
            ) : (
              <>
                <ul className="exp-list" aria-label="Launched bodies" data-testid="exp-list">
                  {shown.map((r) => (
                    <li key={r.id}>
                      <button type="button" className={`exp-row${selected?.id === r.id ? ' is-selected' : ''}`} onClick={() => select(r.id)} aria-pressed={selected?.id === r.id}>
                        <span className={`exp-dot exp-dot-${r.kind}`} aria-hidden="true" />
                        <span className="exp-row-name">
                          {KIND_LABEL[r.kind]} {r.id}
                          <span className="exp-row-model">{r.model === 'geodesic' ? 'full' : 'simpl.'}</span>
                        </span>
                        <span className={`exp-status exp-status-${r.status}`}>{STATUS_TEXT[r.status]}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {selected ? (
                  <dl className="readouts exp-readouts" data-testid="exp-details">
                    <Row label="Distance" value={`${fmt(selected.r, 2)} M`} sub={`closest ${fmt(selected.rMin, 2)} M`} />
                    <Row label="Speed" value={`${fmt(selected.speed, 3)} c`} sub={selected.model === 'geodesic' ? 'seen by a local observer' : 'Newtonian model: not capped at c'} />
                    {selected.kind !== 'photon' ? (
                      <Row
                        label="Clock rate"
                        value={selected.model === 'geodesic' ? `${fmt(selected.clockRate, 3)}×` : '—'}
                        sub={selected.model === 'geodesic' ? `own time ${fmt(selected.tau, 1)} M` : 'no time dilation in this model'}
                      />
                    ) : null}
                    <Row label="Orbits" value={fmt(selected.turns, 2)} sub={selected.bound === null ? 'light' : selected.bound ? 'bound' : 'unbound'} />
                    {selected.kind !== 'photon' ? <Row label="Tide across 2 m" value={fmtG(selected.tidalG)} sub="stretching, along the fall" /> : null}
                    {selected.fragmentsAlive !== null ? <Row label="Fragments" value={`${selected.fragmentsAlive} / ${EXPERIMENT_LIMITS.fragments}`} sub="still flying" /> : null}
                  </dl>
                ) : null}
              </>
            )}
          </div>
        ) : (
          <div className="exp-about">
            <p className="exp-note">
              <strong>Exact (full geodesic):</strong> light and matter follow the geodesics of the Kerr metric you are looking at, integrated in float64 with conserved
              energy, angular momentum and Carter constant (checked against an independent integrator). Clocks, tides and capture follow from it.
            </p>
            <p className="exp-note">
              <strong>Simplified:</strong> Newtonian motion in the Paczyński–Wiita potential. It gets the ISCO (6 M) and the binding energy right to a few percent; it has
              no spin, no time dilation, and bends light by half the real angle.
            </p>
            <p className="exp-note">
              <strong>Not modelled:</strong> light-travel delay (you see the bodies where they are now), redshift of the markers, gravitational radiation, the star's
              own gravity and pressure (a torn star is a cloud of {EXPERIMENT_LIMITS.fragments} non-interacting fragments, "dust"), and the hole's growth.
            </p>
            <p className="exp-note">
              Markers are drawn at least one voxel wide so they stay visible: a probe is not to scale. A star is drawn at its true size ({fmt(SOLAR_RADIUS_M / 1e9, 2)}·10⁹ m for 1 R☉).
              Bodies are cleared when the hole's mass or spin changes.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}

function Row({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="readout">
      <dt>{label}</dt>
      <dd>
        <span className="readout-value">{value}</span>
        {sub ? <span className="readout-sub">{sub}</span> : null}
      </dd>
    </div>
  );
}
