import { describe, expect, it } from 'vitest';
import {
  angleDelta,
  clampOrbit,
  cross,
  degToRad,
  dot,
  easeInOutCubic,
  lerpOrbit,
  orbitBasis,
  orbitPosition,
  smoothingFactor,
  wrapAngle,
  zoomDistance,
  type OrbitLimits,
  type OrbitState,
} from './orbitMath';

const limits: OrbitLimits = { minDistance: 3, maxDistance: 500, minPolar: 0.005, maxPolar: Math.PI - 0.005, maxShift: 1 };
const base: OrbitState = { distance: 60, polar: 1.2, azimuth: 0.7, shiftX: 0, shiftY: 0 };

const len = (v: { x: number; y: number; z: number }) => Math.hypot(v.x, v.y, v.z);

describe('orbitPosition', () => {
  it('equator, azimuth 0 → +X', () => {
    const p = orbitPosition({ ...base, distance: 10, polar: Math.PI / 2, azimuth: 0 });
    expect(p.x).toBeCloseTo(10, 12);
    expect(p.y).toBeCloseTo(0, 12);
    expect(p.z).toBeCloseTo(0, 12);
  });
  it('polar 0 → +Y (looking down on the disk from above)', () => {
    const p = orbitPosition({ ...base, distance: 10, polar: 0 });
    expect(p.y).toBeCloseTo(10, 12);
  });
  it('radius equals distance', () => {
    expect(len(orbitPosition(base))).toBeCloseTo(60, 10);
  });
});

describe('orbitBasis', () => {
  const states: OrbitState[] = [
    base,
    { ...base, polar: Math.PI / 2, azimuth: 0 },
    { ...base, polar: 0.005, azimuth: 2.3 },
    { ...base, polar: Math.PI - 0.005, azimuth: -1.1 },
  ];
  it('is orthonormal and right-handed (right × up = −forward)', () => {
    for (const s of states) {
      const { right, up, forward } = orbitBasis(s);
      expect(len(right)).toBeCloseTo(1, 12);
      expect(len(up)).toBeCloseTo(1, 12);
      expect(len(forward)).toBeCloseTo(1, 12);
      expect(dot(right, up)).toBeCloseTo(0, 12);
      expect(dot(right, forward)).toBeCloseTo(0, 12);
      expect(dot(up, forward)).toBeCloseTo(0, 12);
      const c = cross(right, up);
      expect(c.x).toBeCloseTo(-forward.x, 12);
      expect(c.y).toBeCloseTo(-forward.y, 12);
      expect(c.z).toBeCloseTo(-forward.z, 12);
    }
  });
  it('forward points from the camera to the black hole', () => {
    const p = orbitPosition(base);
    const { forward } = orbitBasis(base);
    expect(forward.x * base.distance).toBeCloseTo(-p.x, 10);
    expect(forward.y * base.distance).toBeCloseTo(-p.y, 10);
    expect(forward.z * base.distance).toBeCloseTo(-p.z, 10);
  });
  it('keeps the spin axis pointing up on screen for an edge-on view (horizontal disk)', () => {
    const { up, right } = orbitBasis({ ...base, polar: Math.PI / 2 });
    expect(up.y).toBeCloseTo(1, 12);
    expect(right.y).toBeCloseTo(0, 12);
  });
  it('has no singularity at the pole', () => {
    const { up, right } = orbitBasis({ ...base, polar: 0 });
    expect(Number.isFinite(up.x + up.y + up.z + right.x + right.z)).toBe(true);
    expect(len(up)).toBeCloseTo(1, 12);
  });
});

describe('angles', () => {
  it('wrapAngle maps into (−π, π]', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI, 12);
    expect(wrapAngle(-3 * Math.PI)).toBeCloseTo(Math.PI, 12);
    expect(wrapAngle(0.5 + 10 * Math.PI)).toBeCloseTo(0.5, 12);
    expect(wrapAngle(-0.25)).toBeCloseTo(-0.25, 12);
  });
  it('angleDelta takes the short way round the seam', () => {
    expect(angleDelta(degToRad(170), degToRad(-170))).toBeCloseTo(degToRad(20), 12);
    expect(angleDelta(degToRad(-170), degToRad(170))).toBeCloseTo(degToRad(-20), 12);
  });
});

describe('lerpOrbit', () => {
  const b: OrbitState = { distance: 6, polar: 0.4, azimuth: -3, shiftX: 0.5, shiftY: -0.5 };
  const a: OrbitState = { distance: 600, polar: 1.4, azimuth: 3, shiftX: 0, shiftY: 0 };
  it('returns the endpoints at t = 0 and t = 1', () => {
    const s0 = lerpOrbit(a, b, 0);
    const s1 = lerpOrbit(a, b, 1);
    expect(s0.distance).toBeCloseTo(a.distance, 9);
    expect(s1.distance).toBeCloseTo(b.distance, 9);
    expect(s1.polar).toBeCloseTo(b.polar, 12);
    expect(s1.shiftX).toBeCloseTo(0.5, 12);
  });
  it('interpolates distance geometrically (midpoint = geometric mean)', () => {
    expect(lerpOrbit(a, b, 0.5).distance).toBeCloseTo(Math.sqrt(600 * 6), 9);
  });
  it('azimuth goes the short way across ±π (3 → −3 rad crosses π, not 0)', () => {
    const mid = lerpOrbit(a, b, 0.5).azimuth;
    expect(Math.abs(Math.abs(mid) - Math.PI)).toBeLessThan(0.2);
  });
});

describe('clamp / zoom', () => {
  it('clampOrbit enforces every limit (incl. the 3 M minimum distance)', () => {
    const s = clampOrbit({ distance: 1, polar: -1, azimuth: 7, shiftX: 5, shiftY: -5 }, limits);
    expect(s.distance).toBe(3);
    expect(s.polar).toBe(0.005);
    expect(s.azimuth).toBeLessThanOrEqual(Math.PI);
    expect(s.shiftX).toBe(1);
    expect(s.shiftY).toBe(-1);
    expect(clampOrbit({ ...base, distance: 1e6, polar: 99 }, limits).distance).toBe(500);
    expect(clampOrbit({ ...base, polar: 99 }, limits).polar).toBeCloseTo(Math.PI - 0.005, 12);
  });
  it('zoom is multiplicative, reversible and clamped', () => {
    const d1 = zoomDistance(60, 100, limits);
    expect(d1).toBeGreaterThan(60);
    expect(zoomDistance(d1, -100, limits)).toBeCloseTo(60, 10);
    expect(zoomDistance(4, -1e6, limits)).toBe(3);
    expect(zoomDistance(400, 1e6, limits)).toBe(500);
  });
});

describe('easing & smoothing', () => {
  it('easeInOutCubic is 0 at 0, 1 at 1, 0.5 at 0.5, monotonic', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 12);
    let p = -1;
    for (let t = 0; t <= 1; t += 0.05) {
      const v = easeInOutCubic(t);
      expect(v).toBeGreaterThanOrEqual(p);
      p = v;
    }
  });
  it('smoothing factor is frame-rate independent: two half steps equal one full step', () => {
    const full = smoothingFactor(1 / 30, 14);
    const half = smoothingFactor(1 / 60, 14);
    expect(1 - (1 - half) * (1 - half)).toBeCloseTo(full, 12);
  });
});
