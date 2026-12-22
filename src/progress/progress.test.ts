import { beforeEach, describe, expect, it } from 'vitest';
import { DISCOVERY_XP, ENTRIES, OBJECTIVES, rankFor } from './catalogue';
import { CODEX_TEXT } from './codexText';
import { progressStore, totalXp } from './progressStore';
import { emptySave, parseSave } from './save';

describe('the catalogue', () => {
  it('has a text at all three levels for every entry, and nothing extra', () => {
    expect(Object.keys(CODEX_TEXT).sort()).toEqual(ENTRIES.map((e) => e.id).sort());
    for (const levels of Object.values(CODEX_TEXT)) {
      expect(levels).toHaveLength(3);
      for (const text of levels) expect(text.length).toBeGreaterThan(40);
    }
  });

  it('reveals only entries that exist, under unique ids', () => {
    const ids = new Set(ENTRIES.map((e) => e.id));
    expect(ids.size).toBe(ENTRIES.length);
    expect(new Set(OBJECTIVES.map((o) => o.id)).size).toBe(OBJECTIVES.length);
    for (const o of OBJECTIVES) for (const r of o.reveals) expect(ids.has(r), `${o.id} → ${r}`).toBe(true);
  });

  it('can reach the top rank with what there is to do', () => {
    const everything = ENTRIES.length * DISCOVERY_XP + OBJECTIVES.reduce((s, o) => s + o.xp, 0);
    expect(rankFor(everything).name).toBe('Pioneer');
    expect(rankFor(0)).toMatchObject({ level: 1, name: 'Cadet', into: 0, span: 200 });
    expect(rankFor(199).level).toBe(1);
    expect(rankFor(200).level).toBe(2);
    expect(rankFor(10_000).span).toBeNull();
  });
});

describe('a saved game', () => {
  it('is read field by field: unknown or broken values are dropped', () => {
    expect(parseSave(null)).toEqual(emptySave());
    expect(parseSave('nonsense')).toEqual(emptySave());
    expect(parseSave({ version: 99, discovered: ['sun'] })).toEqual(emptySave());
    const read = parseSave({ version: 1, discovered: ['sun', 'sun', '__proto__', 5], completed: 'all', visitedPlanets: ['mars', 'pluto'], lastZone: 'nowhere', audio: { master: 9, music: Number.NaN } });
    expect(read).toMatchObject({ discovered: ['sun'], completed: [], visitedPlanets: ['mars'], lastZone: null });
    expect(read.audio).toEqual({ ...emptySave().audio, master: 1 });
  });
});

describe('progress', () => {
  beforeEach(() => progressStore.getState().reset());

  it('pays once for each discovery and objective, and an objective unlocks its entries', () => {
    progressStore.getState().complete('bh-spin');
    progressStore.getState().complete('bh-spin');
    progressStore.getState().discover('isco');
    const s = progressStore.getState();
    expect(s.completed).toEqual(['bh-spin']);
    expect(s.discovered).toEqual(['frame-dragging', 'isco']);
    expect(totalXp(s)).toBe(100 + 2 * DISCOVERY_XP);
  });

  it('completes the grand tour with the eighth planet', () => {
    for (const p of ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus'] as const) progressStore.getState().visitPlanet(p);
    expect(progressStore.getState().completed).not.toContain('sol-tour');
    progressStore.getState().visitPlanet('neptune');
    expect(progressStore.getState().completed).toContain('sol-tour');
    expect(progressStore.getState().toasts.some((t) => t.kind === 'rank')).toBe(true);
  });
});
