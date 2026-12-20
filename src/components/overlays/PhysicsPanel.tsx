import { useState } from 'react';
import { gravitationalRadiusMeters, gravitationalTimeSeconds } from '../../physics/calculations/constants';
import { ergosphereRadius, iscoRadius, outerHorizonRadius, photonOrbitRadius, radiativeEfficiency } from '../../physics/calculations/Kerr';
import { CRITICAL_IMPACT_PARAMETER, PHOTON_SPHERE_RADIUS } from '../../physics/calculations/PhotonSphere';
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
  const spin = useSimulationStore((s) => s.params.spin);
  const [tab, setTab] = useState<PhysicsTab>('mode');
  if (mode !== 'physics') return null;

  const active = PHYSICS_MODES[activeId];
  const rg = gravitationalRadiusMeters(massSolar);
  const rotating = Math.abs(spin) >= 5e-4;
  const isco = iscoRadius(spin);
  const rows: ReadonlyArray<[string, string, number]> = rotating
    ? [
        ['Outer event horizon', 'r₊ = GM/c² (1 + √(1 − a²))', outerHorizonRadius(spin)],
        ['Ergosphere (equator)', 'r = GM/c² (1 + √(1 − a² cos²θ)), θ = 90°', ergosphereRadius(spin, Math.PI / 2)],
        ['Photon orbit, turning with the disk', 'r = 2GM/c² (1 + cos(⅔ arccos(−a)))', photonOrbitRadius(spin)],
        ['ISCO', 'Bardeen–Press–Teukolsky 1972', isco],
      ]
    : [
        ['Event horizon', 'r = 2GM/c²', outerHorizonRadius(0)],
        ['Photon sphere', 'r = 3GM/c²', PHOTON_SPHERE_RADIUS],
        ['Shadow radius (critical impact parameter)', 'b꜀ = 3√3 GM/c²', CRITICAL_IMPACT_PARAMETER],
        ['ISCO', 'r = 6GM/c²', isco],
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
            <h3>{rotating ? `Kerr scales (a = ${formatSig(spin, 3)} M)` : 'Schwarzschild scales'} for {formatMassSolar(massSolar)}</h3>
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
              radiates ≈ {(radiativeEfficiency(spin) * 100).toFixed(2)} % of the infalling rest-mass energy before the ISCO.
            </p>
            <p className="small dim" style={{ marginTop: 8 }} data-testid="orbital-period">
              One circular orbit at the ISCO takes {formatDuration(orbitalPeriodSeconds(isco, massSolar, spin))} (T = 2π (r^(3/2) + a) · GM/c³);
              at 20 M it takes {formatDuration(orbitalPeriodSeconds(20, massSolar, spin))}. The rotation on screen is a visual speed, not real time.
            </p>
            <p className="mono small" style={{ marginTop: 8 }}>
              {rotating
                ? 'Shadow edge: photons on spherical orbits (Bardeen 1973), seen from the camera by a zero-angular-momentum observer'
                : 'sin α = (3√3 M / d) · √(1 − 2M / d) — shadow half-angle seen by a static observer at distance d (Synge 1966)'}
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
              <li>Kerr spacetime: the CPU tracer is compared with an independent Hamiltonian integrator in Boyer–Lindquist coordinates (exit direction ≤ 3·10⁻⁵ rad) and, at a = 0, with the Schwarzschild tracer (≤ 7·10⁻⁶ rad); the shadow edge it finds lies on Bardeen&rsquo;s curve (≤ 10⁻⁸ relative); the shader matches the CPU tracer pixel by pixel; the disk flux conserves energy. The disk itself is still a thin-disk model.</li>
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
