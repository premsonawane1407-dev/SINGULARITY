import type { SimulationController } from '../simulation/SimulationController';
import { simulationStore } from '../stores/simulationStore';
import { uiStore } from '../stores/uiStore';

declare global {
  interface Window {
    /** Present only in dev builds or when the URL contains ?debug — used by the Playwright tests. */
    __SINGULARITY__?: {
      controller: SimulationController;
      /** The vanilla simulation store: tests set parameters directly through its actions. */
      store: typeof simulationStore;
      /** The vanilla interface store (mode, panels, adaptive resolution). */
      ui: typeof uiStore;
      getTelemetry: () => ReturnType<typeof simulationStore.getState>['telemetry'];
      getStatus: () => ReturnType<typeof simulationStore.getState>['status'];
    };
  }
}

export function debugEnabled(): boolean {
  return import.meta.env.DEV || (typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug'));
}

export function installDebugHandle(controller: SimulationController): void {
  if (!debugEnabled()) return;
  window.__SINGULARITY__ = {
    controller,
    store: simulationStore,
    ui: uiStore,
    getTelemetry: () => simulationStore.getState().telemetry,
    getStatus: () => simulationStore.getState().status,
  };
}

export function removeDebugHandle(controller: SimulationController): void {
  if (window.__SINGULARITY__?.controller === controller) delete window.__SINGULARITY__;
}
