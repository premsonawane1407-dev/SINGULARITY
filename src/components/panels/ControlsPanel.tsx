import { useState } from 'react';
import {
  MASS_MAX_SOLAR,
  MASS_MIN_SOLAR,
  MASS_PRESETS,
  PARAM_LIMITS,
  QUALITY_BUDGETS,
  QUALITY_ORDER,
} from '../../simulation/SimulationState';
import { useSimulationStore } from '../../stores/simulationStore';
import { eventHorizonRadiusMeters } from '../../physics/calculations/EventHorizon';
import { formatLength, formatMassSolar, logToValue, valueToLog } from '../../utils/format';
import { BLACKBODY_PEAK_KELVIN } from '../../rendering/colorSchemes';
import { ColourTab, formatKelvin } from './ColourTab';
import { ToolsTab } from './ToolsTab';
import { LockedRow, PanelSection, Segmented, Slider, Tabs, Toggle } from '../controls/Controls';

type ControlsTab = 'scene' | 'light' | 'colour' | 'tools';

const TABS: ReadonlyArray<{ value: ControlsTab; label: string }> = [
  { value: 'scene', label: 'Scene' },
  { value: 'light', label: 'Light & disk' },
  { value: 'colour', label: 'Colour' },
  { value: 'tools', label: 'Tools' },
];

/**
 * Right panel. Only controls that really change something are interactive; controls that need a later
 * milestone are listed once, compactly, with the milestone that delivers them (no fake sliders).
 */
export function ControlsPanel() {
  const [tab, setTab] = useState<ControlsTab>('scene');
  const params = useSimulationStore((s) => s.params);
  const setMass = useSimulationStore((s) => s.setMass);
  const setQuality = useSimulationStore((s) => s.setQuality);
  const setExposure = useSimulationStore((s) => s.setExposure);
  const setStarfield = useSimulationStore((s) => s.setStarfield);
  const setLensing = useSimulationStore((s) => s.setLensing);
  const setDisk = useSimulationStore((s) => s.setDisk);
  const setDiskBrightness = useSimulationStore((s) => s.setDiskBrightness);
  const setDiskTemperature = useSimulationStore((s) => s.setDiskTemperature);
  const setDoppler = useSimulationStore((s) => s.setDoppler);
  const setGlow = useSimulationStore((s) => s.setGlow);
  const setHotSpots = useSimulationStore((s) => s.setHotSpots);
  const setRotationSpeed = useSimulationStore((s) => s.setRotationSpeed);
  const setDiskOuterRadius = useSimulationStore((s) => s.setDiskOuterRadius);

  const activePreset = MASS_PRESETS.find((p) => Math.abs(Math.log(p.massSolar / params.massSolar)) < 1e-3);

  return (
    <aside className="panel panel-right" aria-label="Simulation controls">
      <Tabs<ControlsTab> label="Control groups" idPrefix="ctl" tabs={TABS} value={tab} onChange={setTab} />
      <div role="tabpanel" id="ctl-panel" aria-labelledby={`ctl-tab-${tab}`}>
      {tab === 'tools' ? (
        <ToolsTab />
      ) : tab === 'colour' ? (
        <ColourTab />
      ) : tab === 'scene' ? (
      <>
      <PanelSection title="Black hole">
        <Slider
          id="ctl-mass"
          label="Mass"
          position={valueToLog(params.massSolar, MASS_MIN_SOLAR, MASS_MAX_SOLAR)}
          onPosition={(p) => setMass(logToValue(p, MASS_MIN_SOLAR, MASS_MAX_SOLAR))}
          valueText={formatMassSolar(params.massSolar)}
          hint={`Event horizon ≈ ${formatLength(eventHorizonRadiusMeters(params.massSolar))}. Mass rescales sizes, not the picture.`}
        />
        <div className="chips" role="group" aria-label="Mass presets">
          {MASS_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`chip chip-button${activePreset?.id === p.id ? ' is-active' : ''}`}
              title={p.note}
              onClick={() => setMass(p.massSolar)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </PanelSection>

      <PanelSection title="Rendering">
        <div className="control">
          <div className="control-head">
            <span id="quality-label">Quality</span>
            <span className="control-value">{QUALITY_BUDGETS[params.quality].label}</span>
          </div>
          <Segmented
            label="Quality preset"
            value={params.quality}
            onChange={setQuality}
            options={QUALITY_ORDER.map((q) => ({ value: q, label: QUALITY_BUDGETS[q].label, title: QUALITY_BUDGETS[q].note }))}
          />
          <p className="control-hint">{QUALITY_BUDGETS[params.quality].note}. Resolution only; no physics changes.</p>
        </div>
        <Slider
          id="ctl-exposure"
          label="Exposure"
          position={Math.log(params.exposure / 0.25) / Math.log(4 / 0.25)}
          onPosition={(p) => setExposure(0.25 * Math.pow(4 / 0.25, p))}
          valueText={`${params.exposure.toFixed(2)}×`}
        />
        <Toggle id="ctl-starfield" label="Starfield" checked={params.starfield} onChange={setStarfield} />
      </PanelSection>

      <PanelSection title="Disk motion">
        <Toggle
          id="ctl-hotspots"
          label="Orbiting hot spots"
          checked={params.hotSpots}
          onChange={setHotSpots}
          hint="Warm patches that make the rotation visible; inner ones lap outer ones (Kepler). A visual model."
          disabled={!params.disk}
        />
        <Slider
          id="ctl-rotation"
          label="Rotation speed"
          position={params.rotationSpeed / PARAM_LIMITS.rotationSpeed[1]}
          onPosition={(p) => setRotationSpeed(p * PARAM_LIMITS.rotationSpeed[1])}
          valueText={params.rotationSpeed < 0.005 ? 'frozen' : `${params.rotationSpeed.toFixed(2)}×`}
          hint="Visual speed, not real time: at 1× the innermost orbit takes about 20 s."
          disabled={!params.disk}
        />
      </PanelSection>

      </>
      ) : (
      <>
      <PanelSection title="Light and disk">
        <Toggle
          id="ctl-lensing"
          label="Gravitational lensing"
          checked={params.lensing}
          onChange={setLensing}
          hint="On: light rays follow Schwarzschild geodesics. Off: straight rays (compare)."
        />
        <Toggle id="ctl-disk" label="Accretion disk" checked={params.disk} onChange={setDisk} />
        <Slider
          id="ctl-disk-brightness"
          label="Disk brightness"
          position={Math.log(params.diskBrightness / 0.1) / Math.log(4 / 0.1)}
          onPosition={(p) => setDiskBrightness(0.1 * Math.pow(4 / 0.1, p))}
          valueText={`${params.diskBrightness.toFixed(2)}×`}
          disabled={!params.disk}
        />
        <Slider
          id="ctl-disk-temperature"
          label="Disk temperature"
          position={(params.diskTemperature - 0.5) / 1.3}
          onPosition={(p) => setDiskTemperature(0.5 + p * 1.3)}
          valueText={params.colorScheme === 'blackbody' ? `peak ${formatKelvin(BLACKBODY_PEAK_KELVIN * params.diskTemperature)}` : `${params.diskTemperature.toFixed(2)}×`}
          hint={
            params.colorScheme === 'blackbody'
              ? 'Peak temperature of the disk: hotter gas is bluer. Real disks are far hotter and look blue-white.'
              : 'Shifts the colours toward white (hotter) or emerald (cooler).'
          }
          disabled={!params.disk}
        />
        <Slider
          id="ctl-disk-size"
          label="Disk size"
          position={(params.diskOuterRadius - PARAM_LIMITS.diskOuterRadius[0]) / (PARAM_LIMITS.diskOuterRadius[1] - PARAM_LIMITS.diskOuterRadius[0])}
          onPosition={(p) => setDiskOuterRadius(PARAM_LIMITS.diskOuterRadius[0] + p * (PARAM_LIMITS.diskOuterRadius[1] - PARAM_LIMITS.diskOuterRadius[0]))}
          valueText={`outer edge ${params.diskOuterRadius.toFixed(0)} M`}
          hint="Outer radius of the disk — a model choice. The inner edge is the ISCO (6 M)."
          disabled={!params.disk}
        />
        <Slider
          id="ctl-doppler"
          label="Doppler beaming"
          position={params.doppler}
          onPosition={setDoppler}
          valueText={params.doppler >= 0.995 ? 'physical' : params.doppler < 0.005 ? 'off' : `${Math.round(params.doppler * 100)} % (artistic)`}
          hint="100 % is the physical shift g⁴: one side nearly vanishes. The default is damped."
          disabled={!params.disk}
        />
        <Slider
          id="ctl-glow"
          label="Glow"
          position={params.glow / 2}
          onPosition={(p) => setGlow(p * 2)}
          valueText={params.glow < 0.005 ? 'off' : params.glow.toFixed(2)}
          hint="Camera bloom — an effect, not physics."
        />
      </PanelSection>

      <PanelSection title="Coming next">
        <ul className="locked-list" aria-label="Controls that arrive in later milestones">
          <LockedRow label="Spin a/M" milestone={6} hint="Kerr rotation — fixed at 0 until a validated Kerr solver exists" />
        </ul>
      </PanelSection>
      </>
      )}
      </div>
    </aside>
  );
}
