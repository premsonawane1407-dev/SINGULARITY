import { useEffect } from 'react';
import { CAMERA_PRESETS } from '../camera/CameraPresets';
import { useSimulationController } from '../app/providers/SimulationProvider';
import { simulationStore } from '../stores/simulationStore';
import { flightStore } from '../stores/flightStore';
import { uiStore } from '../stores/uiStore';
import { shellStore } from '../shell/shellStore';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** Global keyboard shortcuts. Ignored while typing in a field; Space/Enter are left to focused buttons. */
export function useHotkeys(): void {
  const controller = useSimulationController();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // (a key something else has used — closing a menu, say — is not used twice)
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target)) return;
      // a menu or a journey is on top: its keys are not the observatory's
      if (shellStore.getState().overlay || shellStore.getState().journey) return;
      const onButton = e.target instanceof HTMLElement && e.target.tagName === 'BUTTON';
      const sim = simulationStore.getState();
      const ui = uiStore.getState();

      // Fly mode: the pilot's own keys are handled by the flight controller; only these belong to the page.
      if (ui.mode === 'flight') {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (ui.settingsOpen) ui.setSettingsOpen(false);
          else if (flightStore.getState().phase === 'menu') ui.setMode('observatory');
          else controller?.flight.end();
        } else if (e.key === 'h' || e.key === 'H') ui.toggleInterfaceHidden();
        else if ((e.key === 'f' || e.key === 'F') && flightStore.getState().phase === 'menu') ui.setMode('observatory');
        return;
      }

      switch (e.key) {
        case ' ':
          if (onButton) return;
          e.preventDefault();
          sim.togglePaused();
          return;
        case 'h':
        case 'H':
          ui.toggleInterfaceHidden();
          return;
        case 'r':
        case 'R':
          controller?.resetCamera();
          return;
        case 'a':
        case 'A':
          sim.setAutoOrbit(!sim.params.autoOrbit);
          return;
        case 'l':
        case 'L':
          sim.setLensing(!sim.params.lensing);
          return;
        case 'o':
        case 'O': {
          const on = !(sim.params.overlayRings || sim.params.overlayCritical);
          sim.setOverlayRings(on);
          sim.setOverlayCritical(on);
          return;
        }
        case 'p':
        case 'P':
          ui.setMode(ui.mode === 'physics' ? 'observatory' : 'physics');
          return;
        case 'e':
        case 'E':
          ui.setMode(ui.mode === 'experiments' ? 'observatory' : 'experiments');
          return;
        case 'f':
        case 'F':
          ui.setMode('flight');
          return;
        case 'Escape':
          // one step back: the popover, then the mode, then the game's pause menu
          e.preventDefault();
          if (ui.settingsOpen) ui.setSettingsOpen(false);
          else if (ui.mode !== 'observatory') ui.setMode('observatory');
          else shellStore.getState().open('pause');
          return;
        default: {
          const preset = CAMERA_PRESETS.find((p) => p.hotkey === e.key);
          if (preset) controller?.flyToPreset(preset.id);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [controller]);
}
