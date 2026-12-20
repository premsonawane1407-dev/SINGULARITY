import { useState } from 'react';
import { gravitationalRadiusMeters, gravitationalTimeSeconds } from '../../physics/calculations/constants';
import { ISCO_RADIATIVE_EFFICIENCY, ISCO_RADIUS } from '../../physics/calculations/ISCO';
import { CRITICAL_IMPACT_PARAMETER, PHOTON_SPHERE_RADIUS } from '../../physics/calculations/PhotonSphere';
import { EVENT_HORIZON_RADIUS } from '../../physics/calculations/EventHorizon';
import { PHYSICS_MODES, VALIDATION_LABEL } from '../../simulation/SimulationState';
import { useSimulationStore } from '../../stores/simulationStore';
import { useUiStore } from '../../stores/uiStore';
import { orbitalPeriodSeconds } from '../../physics/disk/thinDisk';
import { formatDuration, formatLength, formatMassSolar, formatSci, formatSig } from '../../utils/format';
import { Tabs } from '../controls/Controls';

type PhysicsTab = 'mode' | 'scales' | 'validation';

const TABS: ReadonlyArray<{ value: PhysicsTab; label: string }> = [
  { value: 'mode', label: 'This mode' },
  { value: 'scales', label: 'Scales' },
  { value: 'validation', label: 'Validation' },
];

/**
 * "Physics" mode: an honest statement of what the renderer computes right now, which equations
 * are behind the numbers, and what has (not) been validated. Split into tabs so it never needs scrolling.
 */
export function PhysicsPanel() {
  const mode = useUiStore((s) => s.mode);
  const setMode = useUiStore((s) => s.setMode);
  const massSolar = useSimulationStore((s) => s.params.massSolar);
  const activeId = useSimulationStore((s) => s.physicsMode);
  const [tab, setTab] = useState<PhysicsTab>('mode');
  if (mode !== 'physics') return null;

  const active = PHYSICS_MODES[activeId];
  const rg = gravitationalRadiusMeters(massSolar);
  const rows: ReadonlyArray<[string, string, number]> = [
    ['Event horizon', 'r = 2GM/c²', EVENT_HORIZON_RADIUS],
    ['Photon sphere', 'r = 3GM/c²', PHOTON_SPHERE_RADIUS],
    ['Shadow radius (critical impact parameter)', 'b꜀ = 3√3 GM/c²', CRITICAL_IMPACT_PARAMETER],
    ['ISCO', 'r = 6GM/c²', ISCO_RADIUS],
  ];

  return (
    <section className="physics-panel" aria-label="Physics mode" data-testid="physics-panel">
      <header>
        <div>
          <p className="eyebrow">Physics mode</p>
          <h2>{active.title}</h2>
        </div>
        <button type="button" className="chip chip-button" onClick={() => setMode('observatory')}>
          Back to observatory
        </button>
      </header>

      <p className="mode-line">
        <span className="mode-badge">{active.badge}</span>
        <span className={`validity ${active.validation === 'full' ? 'ok' : 'no'}`}>{VALIDATION_LABEL[active.validation]}</span>
      </p>

      <Tabs<PhysicsTab> label="Physics details" idPrefix="phys" tabs={TABS} value={tab} onChange={setTab} />

      <div role="tabpanel" id="phys-panel" aria-labelledby={`phys-tab-${tab}`}>
        {tab === 'mode' ? (
          <>
            <p>{active.summary}</p>
            <div className="two-col">
              <div>
                <h3>Computed in this mode</h3>
                <ul>{active.computed.map((c) => <li key={c}>{c}</li>)}</ul>
              </div>
              <div>
                <h3>Not computed — be careful</h3>
                <ul className="not-computed">{active.notComputed.map((c) => <li key={c}>{c}</li>)}</ul>
              </div>
            </div>
          </>
        ) : null}

        {tab === 'scales' ? (
          <>
            <h3>Schwarzschild scales for {formatMassSolar(massSolar)}</h3>
            <table className="phys-table">
              <thead>
                <tr><th>Quantity</th><th>Formula</th><th>M units</th><th>Physical size</th></tr>
              </thead>
              <tbody>
                {rows.map(([name, formula, value]) => (
                  <tr key={name}>
                    <td>{name}</td>
                    <td className="mono">{formula}</td>
                    <td className="mono">{formatSig(value, 4)}</td>
                    <td className="mono">{formatLength(value * rg)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="small dim" style={{ marginTop: 10 }}>
              1 M = GM/c² = {formatLength(rg)}; light crosses it in {formatSci(gravitationalTimeSeconds(massSolar), 3)} s. A thin disk
              radiates ≈ {(ISCO_RADIATIVE_EFFICIENCY * 100).toFixed(2)} % of the infalling rest-mass energy before the ISCO.
            </p>
            <p className="small dim" style={{ marginTop: 8 }} data-testid="orbital-period">
              One circular orbit at the ISCO takes {formatDuration(orbitalPeriodSeconds(ISCO_RADIUS, massSolar))} (T = 2π · 6^(3/2) · GM/c³);
              at 20 M it takes {formatDuration(orbitalPeriodSeconds(20, massSolar))}. The rotation on screen is a visual speed, not real time.
            </p>
            <p className="mono small" style={{ marginTop: 8 }}>
              sin α = (3√3 M / d) · √(1 − 2M / d) — shadow half-angle seen by a static observer at distance d (Synge 1966)
            </p>
          </>
        ) : null}

        {tab === 'validation' ? (
          <>
            <h3>Validation status</h3>
            <ul className="small">
              <li>Closed-form radii, unit conversions and shadow angle: unit-tested against independent derivations.</li>
              <li>Light bending: the ray integrator is compared with an independent quadrature, the weak-field series 4M/b + 15πM²/(4b²) and the strong-field logarithm; the capture boundary equals 3√3 M.</li>
              <li>The GPU shader is compared with the CPU reference ray by ray in a browser test (deflection angle and disk-hit radius).</li>
              <li>The disk is a <strong>model</strong>: the temperature profile and frequency shift follow the equations, the colour ramp and streaks are visual choices.</li>
              <li>Kerr spacetime: <strong>not implemented yet</strong> (Milestone 06). Nothing is labelled “Kerr” unless it is validated.</li>
            </ul>
            <h3>Mode roadmap</h3>
            <ol className="roadmap">
              {Object.values(PHYSICS_MODES).map((m) => (
                <li key={m.id} className={m.id === activeId ? 'is-current' : ''}>
                  <span className="mode-badge">{m.badge}</span>
                  <span>{m.available ? 'active' : `Milestone ${String(m.milestone).padStart(2, '0')}`}</span>
                </li>
              ))}
            </ol>
          </>
        ) : null}
      </div>
    </section>
  );
}
