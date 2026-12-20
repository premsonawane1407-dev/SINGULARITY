import { PHYSICS_MODES, VALIDATION_LABEL } from '../../simulation/SimulationState';
import { useSimulationStore } from '../../stores/simulationStore';
import { useUiStore } from '../../stores/uiStore';

/** Always-visible identification of the active physics model (decision D-08 / C-10). */
export function PhysicsBadge() {
  const modeId = useSimulationStore((s) => s.physicsMode);
  const setMode = useUiStore((s) => s.setMode);
  const mode = PHYSICS_MODES[modeId];

  return (
    <button
      type="button"
      className="physics-badge"
      onClick={() => setMode('physics')}
      title="Open Physics mode: what is computed here, and how accurately"
      data-testid="physics-badge"
    >
      <span className={`dot ${mode.validation === 'full' ? 'dot-ok' : 'dot-warn'}`} aria-hidden="true" />
      <span className="mode-badge">{mode.badge}</span>
      <span className="badge-note">{VALIDATION_LABEL[mode.validation]}</span>
    </button>
  );
}
