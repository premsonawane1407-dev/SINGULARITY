import { describe, expect, it } from 'vitest';
import {
  DISK_PROFILE_PEAK,
  DISK_PROFILE_PEAK_X,
  diskGFactor,
  diskProfile,
  diskTemperatureNormalized,
  orbitalAngularVelocity,
} from './thinDisk';

/** Golden-section maximum of a unimodal function on [lo, hi]. */
function argmax(f: (x: number) => number, lo: number, hi: number): number {
  const phi = (Math.sqrt(5) - 1) / 2;
  let a = lo;
  let b = hi;
  for (let i = 0; i < 200; i++) {
    const c = b - phi * (b - a);
    const d = a + phi * (b - a);
    if (f(c) > f(d)) b = d;
    else a = c;
  }
  return 0.5 * (a + b);
}

describe('thin-disk temperature profile', () => {
  it('peaks at r = (49/36) r_in, found independently by a numerical maximum search (V-11)', () => {
    const x = argmax(diskProfile, 1.0001, 6);
    expect(x).toBeCloseTo(49 / 36, 6);
    expect(DISK_PROFILE_PEAK_X).toBeCloseTo(x, 6);
  });

  it('is normalised to 1 at the peak, 0 at the inner edge, and falls beyond the peak', () => {
    expect(diskTemperatureNormalized(6 * DISK_PROFILE_PEAK_X)).toBeCloseTo(1, 12);
    expect(diskTemperatureNormalized(6)).toBe(0);
    expect(diskTemperatureNormalized(5)).toBe(0);
    let previous = 1;
    for (const r of [10, 14, 20, 30, 60]) {
      const t = diskTemperatureNormalized(r);
      expect(t).toBeLessThan(previous);
      expect(t).toBeGreaterThan(0);
      previous = t;
    }
  });

  it('has the Newtonian-limit outer slope T ∝ r^(−3/4)', () => {
    const slope = Math.log(diskProfile(2e4) / diskProfile(1e4)) / Math.log(2);
    expect(slope).toBeCloseTo(-0.75, 2);
  });

  it('exposes the exact peak constant used by the shader', () => {
    expect(DISK_PROFILE_PEAK).toBeCloseTo(Math.pow(36 / 49, 0.75) * Math.pow(1 / 7, 0.25), 12); // = 0.487871…
  });
});

describe('circular-orbit angular velocity and frequency shift', () => {
  it('Ω = r^(−3/2): the ISCO value is 6^(−3/2)', () => {
    expect(orbitalAngularVelocity(6)).toBeCloseTo(1 / (6 * Math.sqrt(6)), 12);
  });

  it('with no Doppler term (λ = 0) g is the pure gravitational + transverse-motion factor', () => {
    expect(diskGFactor(10, 0, 1e9)).toBeCloseTo(Math.sqrt(1 - 0.3), 6);
    // static observer at finite distance adds 1/√(1 − 2/d)
    expect(diskGFactor(10, 0, 60)).toBeCloseTo(Math.sqrt(0.7) / Math.sqrt(1 - 2 / 60), 12);
  });

  it('approaching gas (λ > 0) is blue-shifted relative to receding gas (λ < 0)', () => {
    const r = 8;
    const lambda = 7; // photon grazing along the orbital motion
    expect(diskGFactor(r, lambda, 60)).toBeGreaterThan(diskGFactor(r, 0, 60));
    expect(diskGFactor(r, -lambda, 60)).toBeLessThan(diskGFactor(r, 0, 60));
  });

  it('tends to 1 for emitters and observers far away', () => {
    expect(diskGFactor(1e8, 0, 1e8)).toBeCloseTo(1, 6);
  });

  it('matches an independent special-relativistic estimate of the Doppler factor at large radius', () => {
    // Far from the hole the orbital speed is v = r^(−1/2). For a photon travelling along the motion
    // (λ ≈ r) the transverse-free Doppler factor is √((1+v)/(1−v)) · √(1−v²) = 1/(1−v)·√(1−v²)... evaluate both ways.
    const r = 400;
    const v = Math.sqrt(1 / r);
    const gr = diskGFactor(r, r, 1e12);
    const gSr = Math.sqrt(1 - v * v) / (1 - v);
    expect(Math.abs(gr - gSr) / gSr).toBeLessThan(5e-3);
  });
});
