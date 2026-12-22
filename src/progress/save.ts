/**
 * The saved game: its shape, its validation and where it is kept (IndexedDB on this device, nowhere else).
 * A save is data from outside the program, so it is read field by field and anything unknown is dropped.
 */
import { ENTRIES, OBJECTIVES, type EntryId, type ObjectiveId, type ZoneId } from './catalogue';

export const SAVE_VERSION = 1;
export const PLANET_IDS = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const;
export type PlanetId = (typeof PLANET_IDS)[number];

export interface AudioLevels {
  master: number;
  music: number;
  ambience: number;
  effects: number;
}

export interface Save {
  version: typeof SAVE_VERSION;
  discovered: EntryId[];
  completed: ObjectiveId[];
  visitedPlanets: PlanetId[];
  lastZone: ZoneId | null;
  audio: AudioLevels;
}

export const emptySave = (): Save => ({ version: SAVE_VERSION, discovered: [], completed: [], visitedPlanets: [], lastZone: null, audio: { master: 0.8, music: 0.6, ambience: 0.7, effects: 0.8 } });

const known = <T extends string>(value: unknown, allowed: readonly T[]): T[] =>
  Array.isArray(value) ? allowed.filter((id) => value.includes(id)) : [];

const level = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback);

export function parseSave(raw: unknown): Save {
  const base = emptySave();
  if (typeof raw !== 'object' || raw === null) return base;
  const r = raw as Record<string, unknown>;
  if (r['version'] !== SAVE_VERSION) return base;
  const audio = (typeof r['audio'] === 'object' && r['audio'] !== null ? r['audio'] : {}) as Record<string, unknown>;
  const zone = r['lastZone'];
  return {
    version: SAVE_VERSION,
    discovered: known(r['discovered'], ENTRIES.map((e) => e.id)),
    completed: known(r['completed'], OBJECTIVES.map((o) => o.id)),
    visitedPlanets: known(r['visitedPlanets'], PLANET_IDS),
    lastZone: zone === 'blackhole' || zone === 'solar' || zone === 'gravity' ? zone : null,
    audio: {
      master: level(audio['master'], base.audio.master),
      music: level(audio['music'], base.audio.music),
      ambience: level(audio['ambience'], base.audio.ambience),
      effects: level(audio['effects'], base.audio.effects),
    },
  };
}

// ── IndexedDB ─────────────────────────────────────────────────────────────────────────────────
const DB = 'the-singularity';
const STORE = 'save';
const KEY = 'profile';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Storage can be unavailable (private windows, blocked site data): the game then plays on without saving. */
export async function readSave(): Promise<Save> {
  try {
    return parseSave(await transact('readonly', (s) => s.get(KEY)));
  } catch (error) {
    console.warn('[singularity] progress cannot be read on this device', error);
    return emptySave();
  }
}

export async function writeSave(save: Save): Promise<void> {
  try {
    await transact('readwrite', (s) => s.put(save, KEY));
  } catch (error) {
    console.warn('[singularity] progress cannot be saved on this device', error);
  }
}
