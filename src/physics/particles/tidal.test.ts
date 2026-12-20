import { describe, expect, it } from 'vitest';
import { outerHorizonRadius } from '../calculations/Kerr';
import { circularSpeed, createParticle, directionFromHeading, launchParticle, type LaunchInput } from './kerrParticle';
import { SOLAR_RADIUS_M, carterMomentum, kerrTidal, kerrTidalFromCarterMomentum, starRadiusInM, symmetricEigenvalues, tidalAccelerationInG, tidalRadius } from './tidal';
import { referenceTidal } from './tidalReference';

const scenePos = (r: number, theta: number, az: number) => ({ x: r * Math.sin(theta) * Math.cos(az), y: r * Math.cos(theta), z: r * Math.sin(theta) * Math.sin(az) });
function launchInput(o: { a: number; r: number; theta: number; speed: number; heading: number; tilt: number }): LaunchInput {
  const position = scenePos(o.r, o.theta, 0.4);
  return { a: o.a, kind: 'massive', position, direction: directionFromHeading(position, o.heading, o.tilt), speed: o.speed };
}

/** Deterministic pseudo-random numbers in [0, 1). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('symmetric 3×3 eigenvalues', () => {
  it('finds the eigenvalues of known matrices', () => {
    expect(symmetricEigenvalues([[2, 0, 0], [0, -1, 0], [0, 0, 5]])).toEqual([-1, 2, 5]);
    const ev = symmetricEigenvalues([[2, 1, 0], [1, 2, 0], [0, 0, 3]]); // 1, 3, 3
    expect(ev[0]).toBeCloseTo(1, 12);
    expect(ev[1]).toBeCloseTo(3, 12);
    expect(ev[2]).toBeCloseTo(3, 12);
  });
});

describe('the reference (numerical Riemann tensor of the Kerr metric) is itself right', () => {
  it('static observer in Schwarzschild: eigenvalues (−2, 1, 1)/r³, trace-free, u·u = −1', () => {
    for (const r of [3, 6, 12]) {
      const e = Math.sqrt(1 - 2 / r);
      const ref = referenceTidal(0, e, 0, r, 1.1, 0, 0);
      expect(ref.normSquared).toBeCloseTo(-1, 12);
      expect(Math.abs(ref.trace)).toBeLessThan(1e-7 / r ** 3);
      expect(ref.eigenvalues[0] * r ** 3).toBeCloseTo(-2, 6);
      expect(ref.eigenvalues[1] * r ** 3).toBeCloseTo(1, 6);
      expect(ref.eigenvalues[2] * r ** 3).toBeCloseTo(1, 6);
    }
  });
});

describe('tidal tensor of a geodesic (closed form via Ψ₂ and a complex boost)', () => {
  it('a static observer is the Carter frame at a = 0: eigenvalues (−2, 1, 1)/r³', () => {
    const t = kerrTidalFromCarterMomentum(7, 0.3, 0, 0, 0, 0);
    expect(t.eigenvalues[0] * 343).toBeCloseTo(-2, 12);
    expect(t.eigenvalues[1] * 343).toBeCloseTo(1, 12);
    expect(t.eigenvalues[2] * 343).toBeCloseTo(1, 12);
    expect(t.stretch * 343).toBeCloseTo(2, 12);
    expect(t.squeeze * 343).toBeCloseTo(1, 12);
  });

  it('agrees with the Schwarzschild closed form of Marck for any angular momentum: (−(2 + 3L²/r²), 1 + 3L²/r², 1)·M/r³', () => {
    for (const [r, speed, heading, tilt] of [[8, 0.3, 0.7, 0.2], [5, 0.5, 1.9, -0.4], [20, 0.1, 0.0, 0.0], [3.5, 0.6, 3.0, 0.9]] as const) {
      const l = launchParticle(launchInput({ a: 0, r, theta: 1.2, speed, heading, tilt }));
      const L2 = l.constants.L ** 2 + l.constants.Q; // total angular momentum squared (L² + Q)
      const t = kerrTidal(l.state, l.constants);
      const x = (3 * L2) / (r * r);
      const want = [-(2 + x), 1 + x, 1].sort((p, q) => p - q);
      for (let i = 0; i < 3; i++) expect(t.eigenvalues[i]! * r ** 3, `r=${r} v=${speed} λ${i}`).toBeCloseTo(want[i]!, 9);
    }
  });

  it('circular Schwarzschild orbit: radial stretch −(M/r³)(2 + 3L²/r²) with L² = Mr²/(r − 3M)', () => {
    for (const r of [4, 6, 10]) {
      const l = launchParticle(launchInput({ a: 0, r, theta: Math.PI / 2, speed: circularSpeed(r, 0), heading: 0, tilt: 0 }));
      const L2 = (r * r) / (r - 3);
      const t = kerrTidal(l.state, l.constants);
      expect(t.eigenvalues[0]! * r ** 3).toBeCloseTo(-(2 + (3 * L2) / (r * r)), 9);
    }
  });

  it('is trace-free and has the invariant tr(E²) − tr(B²) = 6 Re Ψ₂² for any state in any Kerr spacetime', () => {
    const rand = rng(7);
    for (let n = 0; n < 200; n++) {
      const a = (rand() * 2 - 1) * 0.998;
      const r = 1.5 + rand() * 30;
      const mu = rand() * 2 - 1;
      const p = [(rand() * 2 - 1) * 2, (rand() * 2 - 1) * 2, (rand() * 2 - 1) * 2] as const;
      const t = kerrTidalFromCarterMomentum(r, mu, a, p[0], p[1], p[2]);
      const tr = (m: number[][]) => m[0]![0]! + m[1]![1]! + m[2]![2]!;
      const sq = (m: number[][]) => {
        let s = 0;
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) s += m[i]![j]! * m[j]![i]!;
        return s;
      };
      const scale = 1 / Math.pow(r * r + a * a * mu * mu, 1.5);
      const gamma = Math.sqrt(1 + p[0] ** 2 + p[1] ** 2 + p[2] ** 2);
      expect(Math.abs(tr(t.electric)), 'tr E').toBeLessThan(1e-12 * scale * gamma ** 4);
      expect(Math.abs(tr(t.magnetic)), 'tr B').toBeLessThan(1e-12 * scale * gamma ** 4);
      // Ψ₂² = M²/(r − i a μ)⁶ · …: Re[(r + i a μ)⁶]/Σ⁶
      const sigma = r * r + a * a * mu * mu;
      const re6 = (() => {
        let re = 1;
        let im = 0;
        for (let k = 0; k < 6; k++) [re, im] = [re * r - im * a * mu, re * a * mu + im * r];
        return re;
      })();
      const invariant = (6 * re6) / sigma ** 6;
      expect(sq(t.electric) - sq(t.magnetic), 'E² − B²').toBeCloseTo(invariant, 9 - Math.round(Math.log10(Math.max(1, gamma ** 8))));
    }
  });

  it('matches the numerical Riemann tensor of the Kerr metric (independent): 300 random states, all spins, any speed', () => {
    const rand = rng(2024);
    let worst = 0;
    let n = 0;
    while (n < 300) {
      const a = (rand() * 2 - 1) * 0.998;
      // ≥ 0.3 M above the horizon: closer in, the reference's own finite-difference stencil (step 10⁻³ r) no longer resolves the 1/Δ metric
      const r = outerHorizonRadius(a) + 0.3 + rand() * 25;
      const theta = 0.5 + rand() * (Math.PI - 1);
      const speed = rand() * 0.95;
      const input = launchInput({ a, r, theta, speed, heading: (rand() * 2 - 1) * Math.PI, tilt: (rand() * 2 - 1) * 1.4 });
      let l;
      try {
        l = launchParticle(input);
      } catch {
        continue;
      }
      const { state: s, constants: c } = l;
      const sinTheta = Math.sqrt(1 - s.mu * s.mu);
      const delta = s.r * s.r - 2 * s.r + c.a * c.a;
      const mine = kerrTidal(s, c);
      const ref = referenceTidal(c.a, c.E, c.L, s.r, Math.acos(s.mu), s.rd / delta, -s.mud / sinTheta);
      expect(ref.normSquared).toBeCloseTo(-1, 9);
      const scale = (1 / r ** 3) * (1 + 3 * (mine.gammaCarter * mine.speedCarter) ** 2);
      for (let i = 0; i < 3; i++) worst = Math.max(worst, Math.abs(mine.eigenvalues[i]! - ref.eigenvalues[i]!) / scale);
      n += 1;
    }
    expect(worst).toBeLessThan(1e-4); // measured ≈ 4·10⁻⁵ (the reference's own differencing error); median 10⁻⁶
  });
});

describe('Carter-frame momentum of a particle', () => {
  it('satisfies p₀² = 1 + p₁² + p₂² + p₃² all along an inclined Kerr orbit (the radial and polar equations of motion)', () => {
    const p = createParticle(launchInput({ a: 0.9, r: 14, theta: 1.0, speed: 0.22, heading: 0.35, tilt: 0.5 }));
    let worst = 0;
    for (let t = 2; t <= 300; t += 2) {
      p.advanceTo(t);
      if (p.status !== 'flying') break;
      const m = carterMomentum(p.state, p.constants);
      worst = Math.max(worst, Math.abs(m.p0 * m.p0 - 1 - m.p1 ** 2 - m.p2 ** 2 - m.p3 ** 2) / m.p0 ** 2);
    }
    expect(worst).toBeLessThan(1e-8);
  });
});

describe('physical units', () => {
  it('a 2 m body at the horizon of a 4.3·10⁶ M☉ hole feels ~10⁻⁴ g; of a 10 M☉ hole, 10⁷ g (the supermassive/stellar contrast)', () => {
    const lambda = 2 / 2 ** 3; // radial infall at r = 2 M
    expect(tidalAccelerationInG(lambda, 4.3e6, 2)).toBeGreaterThan(0.8e-4);
    expect(tidalAccelerationInG(lambda, 4.3e6, 2)).toBeLessThan(1.5e-4);
    expect(tidalAccelerationInG(lambda, 10, 2) / 1e7).toBeGreaterThan(0.8);
    expect(tidalAccelerationInG(lambda, 10, 2) / 1e7).toBeLessThan(3);
    // scales as 1/M²
    expect(tidalAccelerationInG(lambda, 1000, 2) / tidalAccelerationInG(lambda, 2000, 2)).toBeCloseTo(4, 12);
  });

  it('the tidal radius of a Sun-like star is ≈ 18 M at 4.3·10⁶ M☉, shrinks relative to M as the hole grows, and lies inside the horizon above ~10⁸ M☉', () => {
    const r1 = tidalRadius(4.3e6, 1, 1);
    expect(r1).toBeGreaterThan(15);
    expect(r1).toBeLessThan(21);
    expect(tidalRadius(4.3e8, 1, 1)).toBeLessThan(r1 / 4);
    expect(tidalRadius(1e9, 1, 1)).toBeLessThan(2); // swallowed whole: r_t is inside the horizon radius 2 M
    expect(starRadiusInM(4.3e6, 1)).toBeCloseTo(SOLAR_RADIUS_M / (4.3e6 * 1476.625), 12);
  });
});
