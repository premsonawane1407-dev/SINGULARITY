import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { DISCOVERY_XP, ENTRIES, OBJECTIVES, objective, rankFor, type EntryId, type ObjectiveId, type ZoneId } from './catalogue';
import { emptySave, readSave, writeSave, type AudioLevels, type PlanetId, PLANET_IDS, type Save } from './save';

export interface Toast {
  id: number;
  kind: 'discovery' | 'objective' | 'rank';
  title: string;
  detail: string;
}

export interface ProgressState extends Save {
  loaded: boolean;
  toasts: Toast[];

  load: () => Promise<void>;
  discover: (id: EntryId) => void;
  complete: (id: ObjectiveId) => void;
  visitPlanet: (id: PlanetId) => void;
  setLastZone: (zone: ZoneId) => void;
  setAudio: (levels: Partial<AudioLevels>) => void;
  dismissToast: (id: number) => void;
  reset: () => void;
}

/** XP is derived from what has been done, so it can never disagree with the lists. */
export function totalXp(save: Pick<Save, 'discovered' | 'completed'>): number {
  return save.discovered.length * DISCOVERY_XP + OBJECTIVES.reduce((sum, o) => sum + (save.completed.includes(o.id) ? o.xp : 0), 0);
}

const snapshot = (s: ProgressState): Save => ({
  version: s.version,
  discovered: s.discovered,
  completed: s.completed,
  visitedPlanets: s.visitedPlanets,
  lastZone: s.lastZone,
  audio: s.audio,
});

let toastCounter = 0;

export const progressStore = createStore<ProgressState>()((set, get) => {
  const persist = () => {
    if (get().loaded) void writeSave(snapshot(get()));
  };
  const toast = (kind: Toast['kind'], title: string, detail: string) => {
    set((s) => ({ toasts: [...s.toasts.slice(-7), { id: ++toastCounter, kind, title, detail }] }));
  };
  /** Apply a change and announce a new rank if the change earned one. */
  const earn = (change: () => void) => {
    const before = rankFor(totalXp(get())).level;
    change();
    const after = rankFor(totalXp(get()));
    if (after.level > before) toast('rank', `Rank ${after.level} · ${after.name}`, 'Promotion');
    persist();
  };

  return {
    ...emptySave(),
    loaded: false,
    toasts: [],

    load: async () => {
      const saved = await readSave();
      // Anything earned while the save was being read is kept.
      set((s) => ({
        ...saved,
        discovered: [...new Set([...saved.discovered, ...s.discovered])],
        completed: [...new Set([...saved.completed, ...s.completed])],
        visitedPlanets: [...new Set([...saved.visitedPlanets, ...s.visitedPlanets])],
        lastZone: s.lastZone ?? saved.lastZone,
        loaded: true,
      }));
      persist();
    },

    discover: (id) => {
      if (get().discovered.includes(id)) return;
      earn(() => {
        set((s) => ({ discovered: [...s.discovered, id] }));
        toast('discovery', ENTRIES.find((e) => e.id === id)!.title, `New codex entry · +${DISCOVERY_XP} XP`);
      });
    },

    complete: (id) => {
      if (get().completed.includes(id)) return;
      const done = objective(id);
      earn(() => {
        set((s) => ({ completed: [...s.completed, id] }));
        toast('objective', done.title, `Objective complete · +${done.xp} XP`);
      });
      for (const entry of done.reveals) get().discover(entry);
    },

    visitPlanet: (id) => {
      if (!get().visitedPlanets.includes(id)) {
        set((s) => ({ visitedPlanets: [...s.visitedPlanets, id] }));
        persist();
      }
      get().discover(PLANET_IDS.indexOf(id) < 4 ? 'rocky-worlds' : 'giant-planets');
      if (get().visitedPlanets.length === PLANET_IDS.length) get().complete('sol-tour');
    },

    setLastZone: (lastZone) => {
      set({ lastZone });
      persist();
    },

    setAudio: (levels) => {
      set((s) => ({ audio: { ...s.audio, ...levels } }));
      persist();
    },

    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    reset: () => {
      set((s) => ({ ...emptySave(), audio: s.audio, toasts: [] }));
      persist();
    },
  };
});

export function useProgress<T>(selector: (state: ProgressState) => T): T {
  return useStore(progressStore, selector);
}
