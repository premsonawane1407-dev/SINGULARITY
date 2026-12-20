import { describe, expect, it } from 'vitest';
import { ExperimentVolume, VOLUME_HALF_STEPS, VOLUME_SIZE, chooseHalf } from './experimentVolume';

describe('chooseHalf', () => {
  it('picks the smallest step that holds the content with a margin and never exceeds the largest', () => {
    expect(chooseHalf(5, 8)).toBe(8);
    expect(chooseHalf(10, 8)).toBe(16);
    expect(chooseHalf(30, 8)).toBe(40);
    expect(chooseHalf(1e6, 8)).toBe(VOLUME_HALF_STEPS[VOLUME_HALF_STEPS.length - 1]);
  });

  it('shrinks only when the content uses under 40 % of the current box (no flicker between sizes)', () => {
    expect(chooseHalf(30, 40)).toBe(40);
    expect(chooseHalf(20, 48)).toBe(48); // needs 24, which is more than 40 % of 48: keep the big box
    expect(chooseHalf(8, 48)).toBe(12); // needs 10.2, well under 40 %: shrink
  });
});

describe('ExperimentVolume rasteriser', () => {
  it('is empty before anything is drawn and after drawing nothing', () => {
    const v = new ExperimentVolume();
    expect(v.isEmpty).toBe(true);
    v.rasterise([], []);
    expect(v.isEmpty).toBe(true);
  });

  it('paints a marker as a smooth blob centred on its position, with the requested colour', () => {
    const v = new ExperimentVolume();
    v.rasterise([{ x: 3, y: -2, z: 5, radius: 0.5, color: [1, 0.5, 0.25], intensity: 1 }], [], 12);
    const centre = v.voxelAt(3, -2, 5)!;
    expect(centre[3]).toBeGreaterThan(200); // nearly opaque core
    // colour ratios of the stored premultiplied emission are the marker's colour
    expect(centre[1] / centre[0]).toBeCloseTo(0.5, 1);
    expect(centre[2] / centre[0]).toBeCloseTo(0.25, 1);
    // falls off with distance
    const off = v.voxelAt(3 + 1.2, -2, 5)!;
    expect(off[3]).toBeLessThan(centre[3]);
    expect(v.voxelAt(-8, 8, -8)![3]).toBe(0);
  });

  it('never draws a marker smaller than about one voxel, so a point-like photon still shows', () => {
    const v = new ExperimentVolume();
    v.rasterise([{ x: 0.01, y: 0.01, z: 0.01, radius: 0, color: [1, 1, 1], intensity: 1 }], [], 16);
    let lit = 0;
    for (let o = 3; o < v.data.length; o += 4) if (v.data[o]! > 20) lit += 1;
    expect(lit).toBeGreaterThanOrEqual(8);
  });

  it('a trail fades from its newest point to its oldest, and drops points outside the box', () => {
    const v = new ExperimentVolume();
    const pts = new Float32Array(3 * 40);
    for (let i = 0; i < 40; i++) {
      pts[3 * i] = -9 + i * 0.45; // oldest at x = −9, newest at x ≈ 8.55
      pts[3 * i + 1] = 0;
      pts[3 * i + 2] = 0;
    }
    v.rasterise([], [{ points: pts, count: 40, color: [0, 1, 1], intensity: 0.9 }], 12);
    const oldest = v.voxelAt(-6, 0, 0)![3];
    const newest = v.voxelAt(8, 0, 0)![3];
    expect(newest).toBeGreaterThan(oldest);
    // half = 8: the points beyond ±8 are outside and silently dropped
    const small = new ExperimentVolume();
    small.rasterise([], [{ points: pts, count: 40, color: [0, 1, 1], intensity: 0.9 }], 8);
    expect(small.voxelAt(7.5, 0, 0)![3]).toBeGreaterThan(0);
    expect(small.voxelAt(-9, 0, 0)).toBeNull();
  });

  it('a trail of widely spaced points is still one continuous line', () => {
    const v = new ExperimentVolume();
    const pts = new Float32Array([-10, 0, 0, -2, 0, 0, 6, 0, 0]); // points 8 M apart: ~10 voxels in a box of half-size 12
    v.rasterise([], [{ points: pts, count: 3, color: [1, 1, 1], intensity: 1 }], 12);
    for (let x = -1.5; x <= 5.5; x += 0.25) expect(v.voxelAt(x, 0, 0)![3], `x = ${x}`).toBeGreaterThan(10);
  });

  it('has the documented size and clears between frames', () => {
    const v = new ExperimentVolume();
    expect(v.data.length).toBe(VOLUME_SIZE ** 3 * 4);
    v.rasterise([{ x: 0, y: 0, z: 0, radius: 1, color: [1, 1, 1], intensity: 1 }], []);
    expect(v.isEmpty).toBe(false);
    v.rasterise([], []);
    expect(v.isEmpty).toBe(true);
  });

  it('the voxel size is 2·half/96', () => {
    const v = new ExperimentVolume();
    v.rasterise([], [], 24);
    expect(v.voxel).toBeCloseTo(0.5, 12);
  });
});
