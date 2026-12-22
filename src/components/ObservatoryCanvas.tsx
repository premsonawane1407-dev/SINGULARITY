import { useEffect, useRef } from 'react';
import { useRegisterController } from '../app/providers/SimulationProvider';
import { UnsupportedGpuError } from '../rendering/capabilities';
import { SimulationController } from '../simulation/SimulationController';
import { DEFAULT_ORBIT } from '../camera/CameraPresets';
import { simulationStore } from '../stores/simulationStore';
import { uiStore } from '../stores/uiStore';
import { decodeShareState } from '../utils/shareState';
import { installDebugHandle, removeDebugHandle } from '../utils/debug';

/**
 * Hosts the WebGL canvas. The controller creates its own <canvas> inside this div, so React
 * StrictMode's mount → unmount → mount in development never reuses a lost GL context.
 */
export function ObservatoryCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const register = useRegisterController();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const { setStatus } = simulationStore.getState();

    // A phone or tablet starts at the Low preset (60 % resolution, 160 steps); a shared link below can still say otherwise.
    if (window.matchMedia?.('(pointer: coarse)').matches === true) simulationStore.getState().setQuality('low');

    // A shared link (#v=1&…) sets the parameters before the first frame; the camera is placed right after.
    const shared = decodeShareState(window.location.hash);
    if (shared.recognised) {
      simulationStore.getState().applyParams(shared.params);
      // A link shows the view that was shared; auto-orbit would drift away from it at once (press A to resume).
      simulationStore.getState().setAutoOrbit(false);
    }

    let controller: SimulationController;
    try {
      controller = new SimulationController(container);
    } catch (error) {
      if (error instanceof UnsupportedGpuError) setStatus('unsupported', error.message);
      else setStatus('error', error instanceof Error ? error.message : String(error));
      return;
    }

    if (shared.recognised) {
      controller.setCameraState({ ...DEFAULT_ORBIT, ...shared.camera });
      // The link has done its job; leaving it in the address bar would go stale as soon as anything changes.
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    const openedMessage = shared.recognised
      ? shared.rejected.length > 0
        ? `Shared view opened (${shared.rejected.length} invalid value(s) ignored)`
        : 'Shared view opened'
      : null;

    register(controller);
    installDebugHandle(controller);
    // The notice appears once the shader has compiled and the first frame is on screen.
    void controller.start().then(() => {
      if (openedMessage) uiStore.getState().showNotice(openedMessage);
    });

    return () => {
      register(null);
      removeDebugHandle(controller);
      controller.dispose();
    };
  }, [register]);

  return <div ref={containerRef} className="stage" />;
}
