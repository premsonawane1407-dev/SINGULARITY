import { describe, expect, it } from 'vitest';
import { ADAPTIVE_DEFAULTS, AdaptiveResolution } from './adaptiveResolution';

/** Feed `seconds` of frames at a constant frame interval, one second per call. */
function run(g: AdaptiveResolution, frameMs: number, seconds: number): number[] {
  const changes: number[] = [];
  for (let s = 0; s < seconds; s++) {
    const r = g.update(Math.round(1000 / frameMs), 1000);
    if (r !== null) changes.push(r);
  }
  return changes;
}

describe('AdaptiveResolution', () => {
  it('starts at full resolution and holds it while the frame rate is fine', () => {
    const g = new AdaptiveResolution();
    expect(g.scale).toBe(1);
    expect(run(g, 16.7, 30)).toEqual([]);
    expect(g.scale).toBe(1);
  });

  it('lowers the scale when frames are slow, never below the floor, and settles after each change', () => {
    const g = new AdaptiveResolution();
    const changes = run(g, 60, 40);
    expect(changes.length).toBeGreaterThan(3);
    for (let i = 1; i < changes.length; i++) expect(changes[i]!).toBeLessThan(changes[i - 1]!);
    expect(g.scale).toBeGreaterThanOrEqual(ADAPTIVE_DEFAULTS.min);
    expect(g.scale).toBeCloseTo(ADAPTIVE_DEFAULTS.min, 6);
    // one step needs a settle window in between: no two changes in consecutive windows
    const g2 = new AdaptiveResolution();
    const seen: number[] = [];
    for (let s = 0; s < 12; s++) seen.push(g2.update(16, 1000) === null ? 0 : 1);
    for (let i = 1; i < seen.length; i++) expect(seen[i]! + seen[i - 1]!).toBeLessThanOrEqual(1);
  });

  it('raises the scale again only after a patient run of fast windows, and stops at 1', () => {
    const g = new AdaptiveResolution();
    run(g, 60, 10);
    const low = g.scale;
    expect(low).toBeLessThan(1);
    expect(run(g, 12, ADAPTIVE_DEFAULTS.risePatience - 1)).toEqual([]);
    run(g, 12, 80);
    expect(g.scale).toBe(1);
  });

  it('ignores idle windows, tab-hidden gaps and the in-between range', () => {
    const g = new AdaptiveResolution();
    expect(run(g, 16, 3)).toEqual([]);
    for (let i = 0; i < 20; i++) expect(g.update(0, 1000)).toBeNull(); // idle: no frames
    expect(g.update(1, 30_000)).toBeNull(); // one frame after a long gap
    expect(run(g, 25, 30)).toEqual([]); // 40 fps: neither slow nor fast
    expect(g.scale).toBe(1);
  });

  it('does not raise the scale on a window that follows a slow one (the range between thresholds)', () => {
    const g = new AdaptiveResolution();
    run(g, 60, 3);
    const s = g.scale;
    expect(run(g, 25, 30)).toEqual([]);
    expect(g.scale).toBe(s);
  });

  it('also helps a very slow machine, a few frames a second', () => {
    const g = new AdaptiveResolution();
    expect(run(g, 200, 6).length).toBeGreaterThan(0);
    expect(g.scale).toBeLessThan(1);
  });

  it('gathers short stretches of drawing into one window before judging', () => {
    const g = new AdaptiveResolution();
    for (let i = 0; i < 3; i++) expect(g.update(3, 180)).toBeNull(); // 540 ms of drawing: not enough yet
    expect(g.update(10, 600)).not.toBeNull(); // past one second, 60 ms a frame: slow
  });

  it('reset returns to full resolution', () => {
    const g = new AdaptiveResolution();
    run(g, 60, 10);
    g.reset();
    expect(g.scale).toBe(1);
  });
});
