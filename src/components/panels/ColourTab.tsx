import {
  BLACKBODY_PEAK_KELVIN,
  COLOR_SCHEMES,
  colorSchemeList,
  legendGradient,
  type ColorSchemeId,
} from '../../rendering/colorSchemes';
import { DISK_PROFILES, DISK_PROFILE_ORDER, PARAM_LIMITS } from '../../simulation/SimulationState';
import { useSimulationStore } from '../../stores/simulationStore';
import { PanelSection, Segmented, Slider } from '../controls/Controls';

/** "10 000 K" — thin groups, no locale surprises. */
export function formatKelvin(kelvin: number): string {
  return `${Math.round(kelvin / 100) * 100} K`.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Fourth tab of the controls panel: how the disk is coloured, and what the colours mean. */
export function ColourTab() {
  const scheme = useSimulationStore((s) => s.params.colorScheme);
  const diskOn = useSimulationStore((s) => s.params.disk);
  const temperature = useSimulationStore((s) => s.params.diskTemperature);
  const setScheme = useSimulationStore((s) => s.setColorScheme);
  const profile = useSimulationStore((s) => s.params.diskProfile);
  const turbulence = useSimulationStore((s) => s.params.turbulence);
  const setProfile = useSimulationStore((s) => s.setDiskProfile);
  const setTurbulence = useSimulationStore((s) => s.setTurbulence);
  const list = colorSchemeList();
  const current = COLOR_SCHEMES[scheme];

  const move = (index: number, delta: number) => {
    const next = list[(index + delta + list.length) % list.length];
    if (!next) return;
    setScheme(next.id);
    document.getElementById(`scheme-${next.id}`)?.focus();
  };

  return (
    <>
    <PanelSection title="Disk colour" aside={<span className="kind-tag" data-testid="scheme-kind">{current.kind}</span>}>
      <div className="chips" role="radiogroup" aria-label="Disk colour scheme">
        {list.map((s, i) => (
          <button
            key={s.id}
            id={`scheme-${s.id}`}
            type="button"
            role="radio"
            aria-checked={s.id === scheme}
            tabIndex={s.id === scheme ? 0 : -1}
            className={`chip chip-button${s.id === scheme ? ' is-active' : ''}`}
            data-testid={`scheme-${s.id}`}
            title={`${s.label} — ${s.kind}`}
            onClick={() => setScheme(s.id as ColorSchemeId)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                e.preventDefault();
                move(i, 1);
              } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                e.preventDefault();
                move(i, -1);
              }
            }}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div
        className="legend-bar"
        style={{ backgroundImage: legendGradient(scheme) }}
        role="img"
        aria-label={`Colour scale of the ${current.label} scheme, from ${current.legend[0]} to ${current.legend[1]}`}
        data-testid="colour-legend"
      />
      <div className="legend-caps" aria-hidden="true">
        <span>{current.legend[0]}</span>
        <span>{current.legend[1]}</span>
      </div>

      <p className="colour-about" data-testid="scheme-about">{current.about}</p>
      {scheme === 'blackbody' ? (
        <p className="colour-about mono" data-testid="scheme-peak">
          Disk peak ≈ {formatKelvin(BLACKBODY_PEAK_KELVIN * temperature)} (Disk temperature slider, Light &amp; disk tab)
        </p>
      ) : null}
      {!diskOn ? <p className="colour-about warn">The accretion disk is switched off, so there is nothing to colour.</p> : null}
    </PanelSection>

    <PanelSection title="Disk model">
      <Segmented
        label="Disk brightness profile"
        value={profile}
        onChange={setProfile}
        options={DISK_PROFILE_ORDER.map((id) => ({ value: id, label: DISK_PROFILES[id].label, title: DISK_PROFILES[id].about }))}
      />
      <p className="colour-about" data-testid="profile-about">{DISK_PROFILES[profile].about}</p>
      <Slider
        id="ctl-turbulence"
        label="Plasma turbulence"
        position={turbulence / PARAM_LIMITS.turbulence[1]}
        onPosition={(p) => setTurbulence(p * PARAM_LIMITS.turbulence[1])}
        valueText={turbulence < 0.005 ? 'off (smooth)' : `${turbulence.toFixed(2)}×`}
        hint="Streaks of hotter and cooler gas, a procedural texture — not a magnetohydrodynamic simulation."
        disabled={!diskOn}
      />
    </PanelSection>
    </>
  );
}
