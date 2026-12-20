import { circularOrbitOmega } from '../calculations/Kerr';
import { describe, expect, it } from 'vitest';
import {
  DISK_PROFILE_PEAK,
  DISK_PROFILE_PEAK_X,
  AZIMUTH_SENSE,
  diskGFactor,
  orbitalPeriodSeconds,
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

describe('direction of rotation (the sense that texture and hot spots must follow)', () => {
  // Far from the hole (r = 400 M) the frequency shift is the special-relativistic Doppler shift, so the
  // sign test needs no strong-field reasoning: gas moving toward the observer must be blueshifted.
  const r = 400;
  const D = 1e6;
  const observer = { x: 0, y: 0, z: D };

  it('azimuth atan2(z, x) decreases with time (the disk turns right-handed about +Y)', () => {
    expect(AZIMUTH_SENSE).toBe(-1);
  });

  it('with that sense, gas moving toward the observer has g > 1 and receding gas g < 1, at every azimuth', () => {
    for (let k = 0; k < 24; k++) {
      const az = (k / 24) * 2 * Math.PI + 0.05;
      const pos = { x: r * Math.cos(az), y: 0, z: r * Math.sin(az) };
      // unit vector from the emitter to the observer, and the photon's L_y/E = (pos × n)_y
      const n = { x: observer.x - pos.x, y: 0, z: observer.z - pos.z };
      const len = Math.hypot(n.x, n.z);
      n.x /= len;
      n.z /= len;
      const lambda = pos.z * n.x - pos.x * n.z;
      // velocity direction: d/dt of (cos az, sin az) with dφ/dt = AZIMUTH_SENSE · Ω
      const v = { x: -Math.sin(az) * AZIMUTH_SENSE, z: Math.cos(az) * AZIMUTH_SENSE };
      const toward = v.x * n.x + v.z * n.z;
      const g = diskGFactor(r, lambda, D);
      if (Math.abs(toward) > 0.05) expect(g > 1, `az = ${((az * 180) / Math.PI).toFixed(0)}°`).toBe(toward > 0);
    }
  });
});

describe('orbital period', () => {
  it('is 2π r^1.5 GM/c³: ≈ 32.6 minutes at the ISCO of a 4.3 million solar-mass hole', () => {
    const minutes = orbitalPeriodSeconds(6, 4.3e6) / 60;
    expect(minutes).toBeGreaterThan(32);
    expect(minutes).toBeLessThan(33.3);
  });

  it('scales as r^1.5 and linearly with mass; ISCO of a 10 solar-mass hole is about 4.5 ms', () => {
    expect(orbitalPeriodSeconds(24, 1e6) / orbitalPeriodSeconds(6, 1e6)).toBeCloseTo(8, 12);
    expect(orbitalPeriodSeconds(6, 2e6) / orbitalPeriodSeconds(6, 1e6)).toBeCloseTo(2, 12);
    expect(orbitalPeriodSeconds(6, 10) * 1000).toBeGreaterThan(4);
    expect(orbitalPeriodSeconds(6, 10) * 1000).toBeLessThan(5);
  });
});

describe('orbital angular velocity of a spinning hole', () => {
  it('equals the Kerr circular-orbit value 1/(r^(3/2) + a), which is the Schwarzschild r^(-3/2) at a = 0', () => {
    expect(orbitalAngularVelocity(12)).toBeCloseTo(Math.pow(12, -1.5), 14);
    for (const a of [-0.998, -0.5, 0.3, 0.9, 0.998]) {
      for (const r of [3, 6, 10, 30]) {
        if (a < 0 && r < 9) continue;
        expect(orbitalAngularVelocity(r, a)).toBeCloseTo(circularOrbitOmega(r, a), 14);
      }
    }
  });

  it('the period is 2π (r^(3/2) + a) GM/c³: at the same Boyer–Lindquist radius prograde gas takes slightly longer, retrograde gas less', () => {
    const t0 = orbitalPeriodSeconds(10, 10);
    expect(orbitalPeriodSeconds(10, 10, 0.9)).toBeGreaterThan(t0);
    expect(orbitalPeriodSeconds(10, 10, -0.9)).toBeLessThan(t0);
    expect(orbitalPeriodSeconds(10, 10, 0.9) / t0).toBeCloseTo((Math.pow(10, 1.5) + 0.9) / Math.pow(10, 1.5), 12);
  });
});
