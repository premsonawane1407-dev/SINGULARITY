import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

export type AppMode = 'observatory' | 'experiments' | 'physics' | 'flight';

export interface UiStoreState {
  mode: AppMode;
  leftOpen: boolean;
  rightOpen: boolean;
  /** Presentation mode: hides every panel so only the black hole remains. */
  interfaceHidden: boolean;
  settingsOpen: boolean;
  /** Short, transient message ("Link copied"); clears itself. */
  notice: { id: number; text: string } | null;

  showNotice: (text: string) => void;
  setMode: (mode: AppMode) => void;
  toggleLeft: () => void;
  toggleRight: () => void;
  toggleInterfaceHidden: () => void;
  setSettingsOpen: (open: boolean) => void;
}

let noticeCounter = 0;

const isWide = () => typeof window !== 'undefined' && window.matchMedia?.('(min-width: 980px)').matches === true;

export const uiStore = createStore<UiStoreState>()((set) => ({
  mode: 'observatory',
  leftOpen: isWide(),
  rightOpen: isWide(),
  interfaceHidden: false,
  settingsOpen: false,
  notice: null,

  showNotice: (text) => {
    const id = ++noticeCounter;
    set({ notice: { id, text } });
    setTimeout(() => {
      if (uiStore.getState().notice?.id === id) uiStore.setState({ notice: null });
    }, 3200);
  },
  setMode: (mode) => set({ mode }),
  // On narrow screens the panels are full-width drawers, so opening one closes the other.
  toggleLeft: () => set((s) => ({ leftOpen: !s.leftOpen, rightOpen: isWide() ? s.rightOpen : false })),
  toggleRight: () => set((s) => ({ rightOpen: !s.rightOpen, leftOpen: isWide() ? s.leftOpen : false })),
  toggleInterfaceHidden: () => set((s) => ({ interfaceHidden: !s.interfaceHidden })),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
}));

export function useUiStore<T>(selector: (state: UiStoreState) => T): T {
  return useStore(uiStore, selector);
}
