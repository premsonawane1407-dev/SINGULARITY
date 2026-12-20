import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import type { MissionId, MissionProgress } from '../game/missions';

/** What the instruments show (refreshed about 15 times a second). */
export interface FlightReadouts {
  /** Distance from the hole's centre and above the horizon, M. */
  r: number;
  altitude: number;
  /** Speed relative to the local frame (c = 1) and the Lorentz factor. */
  speed: number;
  gamma: number;
  /** dt/dτ: seconds outside per second aboard. */
  dilation: number;
  /** The ship's clock and the distant clock, M. */
  tau: number;
  t: number;
  /** Fuel left, 0 … 1. */
  fuel: number;
  /** Tidal stress across a person, g. */
  tideG: number;
  /** Doppler factor towards the black hole (ν_seen / ν_local frame). */
  status: 'flying' | 'horizon' | 'lost';
}

/** A direction drawn on the screen: NDC position in [−1, 1] and whether it is in front of the pilot. */
export interface FlightMarker {
  x: number;
  y: number;
  front: boolean;
}

export type FlightPhase = 'menu' | 'flying' | 'ended';
export type FlightTracking = 'none' | 'hole' | 'prograde';
/** Seen from the pilot's seat, or from a camera behind the shuttle. */
export type FlightView = 'cockpit' | 'chase';

export interface FlightState {
  phase: FlightPhase;
  missionId: MissionId | 'tour';
  /** The tour (autopilot) is flying. */
  autopilot: boolean;
  readouts: FlightReadouts | null;
  mission: MissionProgress | null;
  caption: { id: number; title: string | null; text: string; seconds: number } | null;
  markers: { prograde: FlightMarker; retrograde: FlightMarker; hole: FlightMarker };
  tracking: FlightTracking;
  view: FlightView;
  /** Pointer captured for looking around. */
  pointerLocked: boolean;
  thrusting: boolean;
  soundOn: boolean;
  /** The one-line hint of the mission, shown on request. */
  hintIndex: number;
  paused: boolean;
  /** 0 = clear, 1 = black: the fade when the ship reaches the horizon. */
  fade: number;

  setMission: (id: MissionId | 'tour') => void;
  patch: (partial: Partial<FlightState>) => void;
}

const nowhere: FlightMarker = { x: 0, y: 0, front: false };

export const flightStore = createStore<FlightState>()((set) => ({
  phase: 'menu',
  missionId: 'dive',
  autopilot: false,
  readouts: null,
  mission: null,
  caption: null,
  markers: { prograde: nowhere, retrograde: nowhere, hole: nowhere },
  tracking: 'none',
  view: 'cockpit',
  pointerLocked: false,
  thrusting: false,
  soundOn: true,
  hintIndex: -1,
  paused: false,
  fade: 0,

  setMission: (missionId) => set({ missionId }),
  patch: (partial) => set(partial),
}));

export function useFlightStore<T>(selector: (state: FlightState) => T): T {
  return useStore(flightStore, selector);
}
