import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import type { BodyId } from './bodies';
import { clampJulian, julianDate } from './ephemeris';

/** Days of simulated time per real second. */
export const RATES = [1, 10, 60, 365] as const;
export const RATE_LABELS = ['1 day/s', '10 days/s', '2 months/s', '1 year/s'] as const;

export type ScaleMode = 'readable' | 'true';

export interface SignalState {
  to: BodyId;
  /** One-way light time at the moment of sending, seconds. */
  lightSeconds: number;
  /** 0 … 1 of the way. */
  progress: number;
}

export interface SolarState {
  jd: number;
  /** +1 forwards, −1 backwards. */
  direction: 1 | -1;
  paused: boolean;
  rate: number;
  scale: ScaleMode;
  selected: BodyId | null;
  signal: SignalState | null;

  setJd: (jd: number) => void;
  today: () => void;
  togglePaused: () => void;
  setRate: (rate: number) => void;
  setDirection: (direction: 1 | -1) => void;
  setScale: (scale: ScaleMode) => void;
  select: (id: BodyId | null) => void;
  setSignal: (signal: SignalState | null) => void;
}

const now = () => clampJulian(julianDate(new Date()));

export const solarStore = createStore<SolarState>()((set) => ({
  jd: now(),
  direction: 1,
  paused: true,
  rate: 0,
  scale: 'readable',
  selected: null,
  signal: null,

  setJd: (jd) => set({ jd: clampJulian(jd) }),
  today: () => set({ jd: now(), paused: true }),
  togglePaused: () => set((s) => ({ paused: !s.paused })),
  setRate: (rate) => set({ rate: Math.max(0, Math.min(RATES.length - 1, rate)), paused: false }),
  setDirection: (direction) => set({ direction, paused: false }),
  setScale: (scale) => set({ scale }),
  select: (selected) => set({ selected }),
  setSignal: (signal) => set({ signal }),
}));

export function useSolar<T>(selector: (state: SolarState) => T): T {
  return useStore(solarStore, selector);
}
