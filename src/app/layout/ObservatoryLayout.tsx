import { ObservatoryCanvas } from '../../components/ObservatoryCanvas';
import { PhysicsBadge } from '../../components/interface/PhysicsBadge';
import { TopBar } from '../../components/interface/TopBar';
import { PhysicsPanel } from '../../components/overlays/PhysicsPanel';
import { SettingsPopover } from '../../components/overlays/SettingsPopover';
import { StatusOverlay } from '../../components/overlays/StatusOverlay';
import { BottomBar } from '../../components/panels/BottomBar';
import { ControlsPanel } from '../../components/panels/ControlsPanel';
import { ExperimentsPanel } from '../../components/panels/ExperimentsPanel';
import { InfoPanel } from '../../components/panels/InfoPanel';
import { FlightLayer } from '../../components/flight/FlightLayer';
import { useHotkeys } from '../../hooks/useHotkeys';
import { useFlightStore } from '../../stores/flightStore';
import { useUiStore } from '../../stores/uiStore';

/**
 * Full-bleed canvas with a floating interface layer on top. The layer ignores pointer events
 * except on the panels themselves, so every empty pixel still orbits the camera.
 */
export function ObservatoryLayout() {
  useHotkeys();
  const mode = useUiStore((s) => s.mode);
  const leftOpen = useUiStore((s) => s.leftOpen);
  const rightOpen = useUiStore((s) => s.rightOpen);
  const hidden = useUiStore((s) => s.interfaceHidden);
  const toggleHidden = useUiStore((s) => s.toggleInterfaceHidden);
  const flightPhase = useFlightStore((s) => s.phase);
  const flying = mode === 'flight' && flightPhase !== 'menu';

  return (
    <div className="app" data-mode={mode}>
      <ObservatoryCanvas />
      <div className={`ui-layer${hidden ? ' is-hidden' : ''}`} aria-hidden={hidden}>
        {flying ? null : <TopBar />}
        {mode === 'flight' ? (
          <FlightLayer />
        ) : (
          <>
            <PhysicsBadge />
            {leftOpen ? <InfoPanel /> : null}
            {mode === 'physics' ? <PhysicsPanel /> : mode === 'experiments' ? <ExperimentsPanel /> : rightOpen ? <ControlsPanel /> : null}
            <BottomBar />
          </>
        )}
        <SettingsPopover />
      </div>
      {hidden ? (
        <button type="button" className="show-ui-hint" onClick={toggleHidden}>
          Interface hidden — press <kbd>H</kbd> to show
        </button>
      ) : null}
      <StatusOverlay />
    </div>
  );
}
