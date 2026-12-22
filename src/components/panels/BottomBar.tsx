import { CAMERA_PRESETS } from '../../camera/CameraPresets';
import { useSimulationController } from '../../app/providers/SimulationProvider';
import { QUALITY_BUDGETS, TIME_SCALES } from '../../simulation/SimulationState';
import { useSimulationStore } from '../../stores/simulationStore';
import { formatClock } from '../../utils/format';
import { IconButton, Segmented } from '../controls/Controls';
import { OrbitIcon, PauseIcon, PlayIcon, ResetIcon } from '../controls/Icons';

export function BottomBar() {
  const controller = useSimulationController();
  const paused = useSimulationStore((s) => s.params.paused);
  const timeScale = useSimulationStore((s) => s.params.timeScale);
  const autoOrbit = useSimulationStore((s) => s.params.autoOrbit);
  const quality = useSimulationStore((s) => s.params.quality);
  const telemetry = useSimulationStore((s) => s.telemetry);
  const togglePaused = useSimulationStore((s) => s.togglePaused);
  const setTimeScale = useSimulationStore((s) => s.setTimeScale);
  const setAutoOrbit = useSimulationStore((s) => s.setAutoOrbit);

  const perf = telemetry.idle
    ? 'idle'
    : `${telemetry.fps.toFixed(0)} fps · ${telemetry.frameMs.toFixed(1)} ms`;

  return (
    <footer className="bottombar" aria-label="Playback and camera controls">
      <div className="bar-group">
        <IconButton label={paused ? 'Resume simulation (Space)' : 'Pause simulation (Space)'} onClick={togglePaused} active={paused} testId="pause">
          {paused ? <PlayIcon /> : <PauseIcon />}
        </IconButton>
        <Segmented
          compact
          label="Time multiplier"
          value={timeScale}
          onChange={setTimeScale}
          options={TIME_SCALES.map((t) => ({ value: t, label: `${t}×`, title: `Simulation speed ${t}×` }))}
        />
        <span className="clock" title="Simulation time (frozen while paused)" data-testid="sim-clock">
          t {formatClock(telemetry.simTime)}
        </span>
      </div>

      <div className="bar-group bar-presets" role="group" aria-label="Camera presets">
        {CAMERA_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            className="preset-btn"
            title={`${p.description} (${p.hotkey})`}
            data-testid={`preset-${p.id}`}
            onClick={() => controller?.flyToPreset(p.id)}
          >
            <kbd>{p.hotkey}</kbd>
            {p.label}
          </button>
        ))}
      </div>

      <div className="bar-group">
        <IconButton label={autoOrbit ? 'Stop auto-orbit (A)' : 'Auto-orbit (A)'} onClick={() => setAutoOrbit(!autoOrbit)} active={autoOrbit} testId="auto-orbit">
          <OrbitIcon />
        </IconButton>
        <IconButton label="Reset view (R)" onClick={() => controller?.resetCamera()} testId="reset-view">
          <ResetIcon />
        </IconButton>
        <span
          className={`perf${telemetry.software ? ' perf-warn' : ''}`}
          title={`${telemetry.gpu}${telemetry.software ? ' — software rendering: expect very low frame rates' : ''}`}
          data-testid="perf"
        >
          <span>{perf}</span>
          <span className="perf-sub">
            {telemetry.width}×{telemetry.height} · {QUALITY_BUDGETS[quality].label}
            {telemetry.adaptiveScale < 0.995 ? ` · auto ${Math.round(telemetry.adaptiveScale * 100)} %` : ''}
          </span>
        </span>
      </div>
    </footer>
  );
}
