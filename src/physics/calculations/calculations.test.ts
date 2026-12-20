import { describe, expect, it } from 'vitest';
import {
  ASTRONOMICAL_UNIT_M,
  GRAVITATIONAL_RADIUS_SUN_M,
  GRAVITATIONAL_TIME_SUN_S,
  SPEED_OF_LIGHT,
  gravitationalRadiusMeters,
} from './constants';
import { EVENT_HORIZON_RADIUS, eventHorizonRadiusMeters } from './EventHorizon';
import {
  CRITICAL_IMPACT_PARAMETER,
  PHOTON_SPHERE_RADIUS,
  SHADOW_TO_HORIZON_RATIO,
  shadowAngularRadius,
} from './PhotonSphere';
import {
  ISCO_RADIATIVE_EFFICIENCY,
  ISCO_RADIUS,
  circularOrbitAngularVelocity,
  circularOrbitPeriod,
  circularOrbitSpecificAngularMomentum,
  circularOrbitSpecificEnergy,
} from './ISCO';

/** Golden-section search for the extremum of a unimodal function on [lo, hi]. */
function goldenSection(f: (x: number) => number, lo: number, hi: number, maximise: boolean): number {
  const phi = (Math.sqrt(5) - 1) / 2;
  const g = maximise ? (x: number) => -f(x) : f;
  let a = lo;
  let b = hi;
  let c = b - phi * (b - a);
  let d = a + phi * (b - a);
  for (let i = 0; i < 200; i++) {
    if (g(c) < g(d)) b = d;
    else a = c;
    c = b - phi * (b - a);
    d = a + phi * (b - a);
  }
  return (a + b) / 2;
}

describe('unit conversions', () => {
  it('gravitational radius of the Sun is ~1476.625 m', () => {
    expect(GRAVITATIONAL_RADIUS_SUN_M).toBeCloseTo(1476.625, 2);
  });
  it('gravitational time of the Sun is ~4.9255 µs', () => {
    expect(GRAVITATIONAL_TIME_SUN_S).toBeCloseTo(4.92549e-6, 10);
    expect(GRAVITATIONAL_TIME_SUN_S * SPEED_OF_LIGHT).toBeCloseTo(GRAVITATIONAL_RADIUS_SUN_M, 6);
  });
  it('Schwarzschild radius of the Sun is ~2.953 km (textbook value)', () => {
    expect(eventHorizonRadiusMeters(1)).toBeCloseTo(2953.25, 1);
  });
  it('Sgr A* (4.3e6 Msun) has r_s ≈ 1.27e10 m, ~0.085 AU', () => {
    const rs = eventHorizonRadiusMeters(4.3e6);
    expect(rs / 1.27e10).toBeCloseTo(1, 2);
    expect(rs / ASTRONOMICAL_UNIT_M).toBeGreaterThan(0.08);
    expect(rs / ASTRONOMICAL_UNIT_M).toBeLessThan(0.09);
  });
  it('M87* (6.5e9 Msun) has r_s ≈ 128 AU', () => {
    expect(eventHorizonRadiusMeters(6.5e9) / ASTRONOMICAL_UNIT_M).toBeCloseTo(128.3, 0);
  });
  it('rejects non-positive masses', () => {
    expect(() => gravitationalRadiusMeters(0)).toThrow(RangeError);
    expect(() => gravitationalRadiusMeters(-1)).toThrow(RangeError);
    expect(() => gravitationalRadiusMeters(Number.NaN)).toThrow(RangeError);
  });
});

describe('event horizon', () => {
  it('is at r = 2 M', () => {
    expect(EVENT_HORIZON_RADIUS).toBe(2);
  });
});

describe('photon sphere and shadow (independent derivation from the effective potential)', () => {
  const V = (r: number) => (1 - 2 / r) / (r * r); // photon effective potential per L²
  const rPeak = goldenSection(V, 2.01, 20, true);

  it('photon sphere radius equals the maximum of V(r): r = 3', () => {
    expect(rPeak).toBeCloseTo(3, 5);
    expect(PHOTON_SPHERE_RADIUS).toBe(3);
  });
  it('critical impact parameter equals 1/sqrt(V_max) = 3√3', () => {
    expect(1 / Math.sqrt(V(rPeak))).toBeCloseTo(CRITICAL_IMPACT_PARAMETER, 8);
    expect(CRITICAL_IMPACT_PARAMETER).toBeCloseTo(5.196152422706632, 12);
  });
  it('shadow is 3√3/2 ≈ 2.598 horizon radii', () => {
    expect(SHADOW_TO_HORIZON_RATIO).toBeCloseTo(2.598076211353316, 12);
  });
  it('shadow angular radius is exactly 45° for an observer at r = 6 M', () => {
    expect(shadowAngularRadius(6)).toBeCloseTo(Math.PI / 4, 12);
  });
  it('shadow angular radius is exactly 90° at the photon sphere', () => {
    expect(shadowAngularRadius(3)).toBeCloseTo(Math.PI / 2, 12);
  });
  it('matches b = r sinψ/√(1−2/r) = b_c at the shadow edge for several distances', () => {
    for (const r of [3.5, 4, 8, 20, 60, 500]) {
      const psi = shadowAngularRadius(r);
      const b = (r * Math.sin(psi)) / Math.sqrt(1 - 2 / r);
      expect(b).toBeCloseTo(1 / Math.sqrt(V(rPeak)), 8);
    }
  });
  it('tends to b_c / r for a distant observer', () => {
    const r = 1e6;
    expect(shadowAngularRadius(r) * r).toBeCloseTo(CRITICAL_IMPACT_PARAMETER, 3);
  });
  it('decreases monotonically outside the photon sphere', () => {
    let previous = shadowAngularRadius(3);
    for (let r = 3.1; r < 200; r *= 1.07) {
      const a = shadowAngularRadius(r);
      expect(a).toBeLessThan(previous);
      previous = a;
    }
  });
  it('exceeds a hemisphere inside the photon sphere and tends to π at the horizon', () => {
    expect(shadowAngularRadius(2.5)).toBeGreaterThan(Math.PI / 2);
    expect(shadowAngularRadius(2.0001)).toBeGreaterThan(Math.PI - 0.02);
  });
  it('refuses observers at or inside the horizon', () => {
    expect(() => shadowAngularRadius(2)).toThrow(RangeError);
    expect(() => shadowAngularRadius(1)).toThrow(RangeError);
    expect(() => shadowAngularRadius(Number.NaN)).toThrow(RangeError);
  });
});

describe('ISCO and circular orbits (independent derivation from the stability boundary)', () => {
  it('ISCO is the minimum of the circular-orbit angular momentum L(r)', () => {
    const rMin = goldenSection(circularOrbitSpecificAngularMomentum, 3.001, 40, false);
    expect(rMin).toBeCloseTo(ISCO_RADIUS, 4);
  });
  it('ISCO is also the minimum of the circular-orbit energy E(r)', () => {
    const rMin = goldenSection(circularOrbitSpecificEnergy, 3.001, 40, false);
    expect(rMin).toBeCloseTo(ISCO_RADIUS, 4);
  });
  it('E_ISCO = 2√2/3 and L_ISCO = 2√3 (textbook values)', () => {
    expect(circularOrbitSpecificEnergy(6)).toBeCloseTo((2 * Math.SQRT2) / 3, 12);
    expect(circularOrbitSpecificAngularMomentum(6)).toBeCloseTo(2 * Math.sqrt(3), 12);
  });
  it('radiative efficiency of a Schwarzschild disk is ≈ 5.72 %', () => {
    expect(ISCO_RADIATIVE_EFFICIENCY).toBeCloseTo(0.0571910, 6);
  });
  it('Kepler: Ω² r³ = 1 and the period is 2π/Ω', () => {
    for (const r of [4, 6, 10, 50]) {
      const omega = circularOrbitAngularVelocity(r);
      expect(omega * omega * r ** 3).toBeCloseTo(1, 12);
      expect(circularOrbitPeriod(r)).toBeCloseTo((2 * Math.PI) / omega, 9);
    }
  });
  it('energy tends to 1 (rest mass) at large radius', () => {
    expect(circularOrbitSpecificEnergy(1e6)).toBeCloseTo(1, 5);
  });
  it('no circular orbit at or inside the photon sphere', () => {
    expect(() => circularOrbitSpecificEnergy(3)).toThrow(RangeError);
    expect(() => circularOrbitAngularVelocity(2)).toThrow(RangeError);
  });
});
