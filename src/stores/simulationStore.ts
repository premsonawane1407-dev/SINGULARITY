import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { isColorSchemeId, type ColorSchemeId } from '../rendering/colorSchemes';
import {
  ACTIVE_PHYSICS_MODE,
  INITIAL_TELEMETRY,
  PARAM_LIMITS,
  createDefaultParams,
  isDiskProfileId,
  isImageOrderId,
  physicsModeFor,
  type DiskProfileId,
  type ImageOrderId,
  type PhysicsModeId,
  type QualityPreset,
  type SimulationParams,
  type SimulationStatus,
  type Telemetry,
} from '../simulation/SimulationState';

export interface SimulationStoreState {
  params: SimulationParams;
  telemetry: Telemetry;
  status: SimulationStatus;
  statusMessage: string;
  physicsMode: PhysicsModeId;

  setMass: (massSolar: number) => void;
  setQuality: (quality: QualityPreset) => void;
  setExposure: (exposure: number) => void;
  setStarfield: (on: boolean) => void;
  setLensing: (on: boolean) => void;
  setDisk: (on: boolean) => void;
  setDiskBrightness: (value: number) => void;
  setDiskTemperature: (value: number) => void;
  setDoppler: (value: number) => void;
  setGlow: (value: number) => void;
  setDiskOuterRadius: (value: number) => void;
  setSpin: (value: number) => void;
  setDiskProfile: (profile: DiskProfileId) => void;
  setTurbulence: (value: number) => void;
  setImageOrder: (order: ImageOrderId) => void;
  setHotSpots: (on: boolean) => void;
  setRotationSpeed: (value: number) => void;
  setOverlayRings: (on: boolean) => void;
  setOverlayCritical: (on: boolean) => void;
  setColorScheme: (scheme: ColorSchemeId) => void;
  /** Apply several parameters at once (shared links); every value is clamped to its allowed range. */
  applyParams: (partial: Partial<SimulationParams>) => void;
  /** Back to the default look (mass, quality, lensing, disk, glow, overlays…); time, pause and motion settings are kept. */
  resetVisuals: () => void;
  setAutoOrbit: (on: boolean) => void;
  setPaused: (paused: boolean) => void;
  togglePaused: () => void;
  setTimeScale: (scale: number) => void;
  setReducedMotion: (reduced: boolean) => void;
  setTelemetry: (telemetry: Telemetry) => void;
  setStatus: (status: SimulationStatus, message?: string) => void;
}

const clampValue = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Vanilla (framework-free) store: the simulation controller subscribes to it directly, React reads
 * it through `useSimulationStore`. Telemetry is written at ~4 Hz so the UI does not re-render per frame.
 */
export const simulationStore = createStore<SimulationStoreState>()((set) => ({
  params: createDefaultParams(),
  telemetry: INITIAL_TELEMETRY,
  status: 'initializing',
  statusMessage: '',
  physicsMode: ACTIVE_PHYSICS_MODE,

  setMass: (massSolar) =>
    set((s) => ({ params: { ...s.params, massSolar: clampValue(massSolar, ...PARAM_LIMITS.massSolar) } })),
  setQuality: (quality) => set((s) => ({ params: { ...s.params, quality } })),
  setExposure: (exposure) => set((s) => ({ params: { ...s.params, exposure: clampValue(exposure, ...PARAM_LIMITS.exposure) } })),
  setStarfield: (starfield) => set((s) => ({ params: { ...s.params, starfield } })),
  setLensing: (lensing) => set((s) => ({ params: { ...s.params, lensing }, physicsMode: physicsModeFor(lensing, s.params.spin) })),
  setDisk: (disk) => set((s) => ({ params: { ...s.params, disk } })),
  setDiskBrightness: (v) => set((s) => ({ params: { ...s.params, diskBrightness: clampValue(v, ...PARAM_LIMITS.diskBrightness) } })),
  setDiskTemperature: (v) => set((s) => ({ params: { ...s.params, diskTemperature: clampValue(v, ...PARAM_LIMITS.diskTemperature) } })),
  setDoppler: (v) => set((s) => ({ params: { ...s.params, doppler: clampValue(v, ...PARAM_LIMITS.doppler) } })),
  setGlow: (v) => set((s) => ({ params: { ...s.params, glow: clampValue(v, ...PARAM_LIMITS.glow) } })),
  setDiskOuterRadius: (v) => set((s) => ({ params: { ...s.params, diskOuterRadius: clampValue(v, ...PARAM_LIMITS.diskOuterRadius) } })),
  setSpin: (v) =>
    set((s) => {
      const spin = Number.isFinite(v) ? clampValue(Math.round(v * 1000) / 1000, ...PARAM_LIMITS.spin) : 0; // thousandths: what a share link and the readout carry
      return { params: { ...s.params, spin }, physicsMode: physicsModeFor(s.params.lensing, spin) };
    }),
  setDiskProfile: (diskProfile) => set((s) => (isDiskProfileId(diskProfile) ? { params: { ...s.params, diskProfile } } : s)),
  setTurbulence: (v) => set((s) => ({ params: { ...s.params, turbulence: clampValue(v, ...PARAM_LIMITS.turbulence) } })),
  setImageOrder: (imageOrder) => set((s) => (isImageOrderId(imageOrder) ? { params: { ...s.params, imageOrder } } : s)),
  setHotSpots: (hotSpots) => set((s) => ({ params: { ...s.params, hotSpots } })),
  setRotationSpeed: (v) => set((s) => ({ params: { ...s.params, rotationSpeed: clampValue(v, ...PARAM_LIMITS.rotationSpeed) } })),
  setOverlayRings: (overlayRings) => set((s) => ({ params: { ...s.params, overlayRings } })),
  setOverlayCritical: (overlayCritical) => set((s) => ({ params: { ...s.params, overlayCritical } })),
  setColorScheme: (colorScheme) => set((s) => (isColorSchemeId(colorScheme) ? { params: { ...s.params, colorScheme } } : s)),
  applyParams: (partial) =>
    set((s) => {
      const p = { ...s.params, ...partial };
      p.massSolar = clampValue(p.massSolar, ...PARAM_LIMITS.massSolar);
      p.exposure = clampValue(p.exposure, ...PARAM_LIMITS.exposure);
      p.diskBrightness = clampValue(p.diskBrightness, ...PARAM_LIMITS.diskBrightness);
      p.diskTemperature = clampValue(p.diskTemperature, ...PARAM_LIMITS.diskTemperature);
      p.doppler = clampValue(p.doppler, ...PARAM_LIMITS.doppler);
      p.glow = clampValue(p.glow, ...PARAM_LIMITS.glow);
      p.diskOuterRadius = clampValue(p.diskOuterRadius, ...PARAM_LIMITS.diskOuterRadius);
      p.rotationSpeed = clampValue(p.rotationSpeed, ...PARAM_LIMITS.rotationSpeed);
      p.turbulence = clampValue(p.turbulence, ...PARAM_LIMITS.turbulence);
      p.spin = Number.isFinite(p.spin) ? clampValue(p.spin, ...PARAM_LIMITS.spin) : 0;
      if (!isDiskProfileId(p.diskProfile)) p.diskProfile = s.params.diskProfile;
      if (!isImageOrderId(p.imageOrder)) p.imageOrder = s.params.imageOrder;
      if (!isColorSchemeId(p.colorScheme)) p.colorScheme = s.params.colorScheme;
      return { params: p, physicsMode: physicsModeFor(p.lensing, p.spin) };
    }),
  resetVisuals: () =>
    set((s) => {
      const d = createDefaultParams();
      const params = { ...d, paused: s.params.paused, timeScale: s.params.timeScale, autoOrbit: s.params.autoOrbit, reducedMotion: s.params.reducedMotion };
      return { params, physicsMode: physicsModeFor(params.lensing, params.spin) };
    }),
  setAutoOrbit: (autoOrbit) => set((s) => ({ params: { ...s.params, autoOrbit } })),
  setPaused: (paused) => set((s) => ({ params: { ...s.params, paused } })),
  togglePaused: () => set((s) => ({ params: { ...s.params, paused: !s.params.paused } })),
  setTimeScale: (timeScale) => set((s) => ({ params: { ...s.params, timeScale: clampValue(timeScale, 0.05, 16) } })),
  setReducedMotion: (reducedMotion) => set((s) => ({ params: { ...s.params, reducedMotion } })),
  setTelemetry: (telemetry) => set({ telemetry }),
  setStatus: (status, statusMessage = '') => set({ status, statusMessage }),
}));

export function useSimulationStore<T>(selector: (state: SimulationStoreState) => T): T {
  return useStore(simulationStore, selector);
}
