import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { DEFAULT_LAUNCH, EXPERIMENT_LIMITS, type BodyReadout, type LaunchSpec } from '../physics/particles/experiment';

/**
 * UI-facing state of the experiments: what the launcher is set to, and the readouts of the bodies in flight.
 * The bodies themselves (and their physics) live in the simulation controller; it publishes readouts here a few times a second.
 */
export interface ExperimentStoreState {
  /** The launcher's current settings. */
  draft: LaunchSpec;
  /** Radius of the star in solar radii (mass fixed at 1 M☉). */
  starRadiusSolar: number;
  /** Readouts of every body, oldest first. */
  readouts: readonly BodyReadout[];
  /** Tidal radius and star radius for the present hole, M (published with the readouts). */
  tidalRadiusM: number;
  starRadiusM: number;
  /** Coordinate time reached, M. */
  time: number;
  /** The body whose details are shown (null = the newest). */
  selectedId: number | null;
  /** Last problem with a launch ("inside the horizon"), shown once. */
  problem: string | null;

  setDraft: (patch: Partial<LaunchSpec>) => void;
  setStarRadius: (solarRadii: number) => void;
  setReadouts: (readouts: readonly BodyReadout[], tidalRadiusM: number, starRadiusM: number, time: number) => void;
  select: (id: number | null) => void;
  setProblem: (problem: string | null) => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const experimentStore = createStore<ExperimentStoreState>()((set) => ({
  draft: { ...DEFAULT_LAUNCH },
  starRadiusSolar: 1,
  readouts: [],
  tidalRadiusM: 0,
  starRadiusM: 0,
  time: 0,
  selectedId: null,
  problem: null,

  setDraft: (patch) =>
    set((s) => {
      const next = { ...s.draft, ...patch };
      if (!Number.isFinite(next.radius)) next.radius = s.draft.radius;
      next.radius = clamp(next.radius, 1.05, EXPERIMENT_LIMITS.radius.max);
      next.speed = clamp(Number.isFinite(next.speed) ? next.speed : s.draft.speed, EXPERIMENT_LIMITS.speed.min, EXPERIMENT_LIMITS.speed.max);
      next.heading = clamp(Number.isFinite(next.heading) ? next.heading : s.draft.heading, -180, 180);
      next.tilt = clamp(Number.isFinite(next.tilt) ? next.tilt : s.draft.tilt, -90, 90);
      next.latitude = clamp(Number.isFinite(next.latitude) ? next.latitude : s.draft.latitude, -80, 80);
      next.phase = ((Number.isFinite(next.phase) ? next.phase : s.draft.phase) % 360 + 360) % 360;
      return { draft: next, problem: null };
    }),
  setStarRadius: (starRadiusSolar) => set({ starRadiusSolar: clamp(Number.isFinite(starRadiusSolar) ? starRadiusSolar : 1, EXPERIMENT_LIMITS.starRadiusSolar.min, EXPERIMENT_LIMITS.starRadiusSolar.max) }),
  setReadouts: (readouts, tidalRadiusM, starRadiusM, time) => set({ readouts, tidalRadiusM, starRadiusM, time }),
  select: (selectedId) => set({ selectedId }),
  setProblem: (problem) => set({ problem }),
}));

export function useExperimentStore<T>(selector: (state: ExperimentStoreState) => T): T {
  return useStore(experimentStore, selector);
}
