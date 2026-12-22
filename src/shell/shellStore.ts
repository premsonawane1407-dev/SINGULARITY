/**
 * Where the player is: which screen, which overlay on top of it, and the journey between two places.
 * The screens are the game's own "routes"; only the first one is read from the address.
 */
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import type { EntryId, ZoneId } from '../progress/catalogue';

export type Screen = 'title' | 'menu' | 'map' | ZoneId;
export type Overlay = 'pause' | 'codex' | 'missions' | 'settings' | 'credits';

export const isZone = (screen: Screen): screen is ZoneId => screen === 'blackhole' || screen === 'solar' || screen === 'gravity';

export interface Journey {
  id: number;
  to: ZoneId;
}

export interface ShellState {
  screen: Screen;
  overlay: Overlay | null;
  /** The overlay to return to when this one is closed (codex opened from the pause menu goes back there). */
  under: Overlay | null;
  journey: Journey | null;
  /** Codex entry to show when the codex opens. */
  codexEntry: EntryId | null;

  go: (screen: Screen) => void;
  /** Go to a zone through the warp transition. */
  travel: (to: ZoneId) => void;
  arrive: () => void;
  endJourney: () => void;
  open: (overlay: Overlay, entry?: EntryId) => void;
  close: () => void;
}

/** A shared link opens the observatory; `?zone=` opens a place directly; otherwise the title screen. */
export function initialScreen(search: string, hash: string): Screen {
  if (/^#v=\d/.test(hash)) return 'blackhole';
  const zone = new URLSearchParams(search).get('zone');
  return zone === 'blackhole' || zone === 'solar' || zone === 'gravity' || zone === 'map' || zone === 'menu' ? zone : 'title';
}

let journeys = 0;

export const shellStore = createStore<ShellState>()((set, get) => ({
  screen: typeof window === 'undefined' ? 'title' : initialScreen(window.location.search, window.location.hash),
  overlay: null,
  under: null,
  journey: null,
  codexEntry: null,

  go: (screen) => set({ screen, overlay: null, under: null }),
  travel: (to) => {
    if (get().screen === to) set({ overlay: null, under: null });
    else set({ journey: { id: ++journeys, to }, overlay: null, under: null });
  },
  arrive: () => {
    const { journey } = get();
    if (journey) set({ screen: journey.to });
  },
  endJourney: () => set({ journey: null }),
  open: (overlay, entry) => set((s) => ({ overlay, under: s.overlay === 'pause' && overlay !== 'pause' ? 'pause' : null, codexEntry: entry ?? null })),
  close: () => set((s) => ({ overlay: s.under, under: null })),
}));

export function useShell<T>(selector: (state: ShellState) => T): T {
  return useStore(shellStore, selector);
}
