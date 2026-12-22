import { useEffect, useRef } from 'react';
import { QUALITY_BUDGETS, QUALITY_ORDER } from '../../simulation/SimulationState';
import { useSimulationStore } from '../../stores/simulationStore';
import { useUiStore } from '../../stores/uiStore';
import { Segmented, Toggle } from '../controls/Controls';

const SHORTCUTS: ReadonlyArray<[string, string]> = [
  ['Drag / one finger', 'Orbit'],
  ['Wheel / pinch', 'Zoom'],
  ['Right-drag / two fingers', 'Pan'],
  ['Arrow keys · + −', 'Orbit · zoom (canvas focused)'],
  ['1 – 6', 'Camera presets'],
  ['Space', 'Pause / resume'],
  ['A', 'Auto-orbit'],
  ['R', 'Reset view'],
  ['L', 'Lensing on / off'],
  ['O', 'Overlays on / off'],
  ['P', 'Physics mode'],
  ['H', 'Hide / show interface'],
];

export function SettingsPopover() {
  const open = useUiStore((s) => s.settingsOpen);
  const setOpen = useUiStore((s) => s.setSettingsOpen);
  const adaptive = useUiStore((s) => s.adaptive);
  const setAdaptive = useUiStore((s) => s.setAdaptive);
  const params = useSimulationStore((s) => s.params);
  const telemetry = useSimulationStore((s) => s.telemetry);
  const setQuality = useSimulationStore((s) => s.setQuality);
  const setReducedMotion = useSimulationStore((s) => s.setReducedMotion);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (ref.current && target && !ref.current.contains(target) && !target.closest('[data-testid="settings"]')) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, [open, setOpen]);

  if (!open) return null;

  return (
    <div className="popover" role="dialog" aria-label="Settings" ref={ref} data-testid="settings-popover">
      <h2>Settings</h2>

      <div className="control">
        <div className="control-head">
          <span>Render quality</span>
        </div>
        <Segmented
          label="Render quality"
          value={params.quality}
          onChange={setQuality}
          options={QUALITY_ORDER.map((q) => ({ value: q, label: QUALITY_BUDGETS[q].label, title: QUALITY_BUDGETS[q].note }))}
        />
      </div>

      <Toggle
        id="set-adaptive"
        label="Adaptive resolution"
        checked={adaptive}
        onChange={setAdaptive}
        hint="Draws fewer pixels when frames get slow and returns to full size when the GPU keeps up. The physics is unchanged."
      />

      <Toggle
        id="set-reduced"
        label="Reduce motion"
        checked={params.reducedMotion}
        onChange={setReducedMotion}
        hint="Camera flights jump instead of gliding. Follows your system setting by default."
      />

      <div className="popover-section">
        <h3>Graphics</h3>
        <p className="mono small" data-testid="gpu-name">{telemetry.gpu}</p>
        {telemetry.software ? (
          <p className="warn small">Software rendering detected. Ray tracing will be very slow; enable hardware acceleration in your browser.</p>
        ) : null}
        <p className="small dim" data-testid="app-version">
          THE SINGULARITY {__APP_VERSION__}
        </p>
        <p className="small dim">
          Drawing buffer {telemetry.width}×{telemetry.height} (pixel ratio {telemetry.pixelRatio.toFixed(2)}). WebGL 2.
        </p>
      </div>

      <div className="popover-section">
        <h3>Shortcuts</h3>
        <dl className="shortcuts">
          {SHORTCUTS.map(([keys, action]) => (
            <div key={keys}>
              <dt>{keys}</dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
