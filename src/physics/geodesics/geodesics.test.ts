import { describe, expect, it } from 'vitest';
import { CRITICAL_IMPACT_PARAMETER, shadowAngularRadius } from '../calculations/PhotonSphere';
import {
  STRONG_FIELD_CONSTANT,
  closestApproach,
  deflectionAngle,
  deflectionStrongField,
  deflectionWeakField,
  turningPointRoots,
} from './deflection';
import { RAY_SETTINGS, binetRk4, traceRay, type Vec3 } from './schwarzschildRay';

const BC = CRITICAL_IMPACT_PARAMETER;

/** Equatorial observer at distance d looking inward at local angle psi from the inward radial direction. */
function inwardRay(d: number, psi: number) {
  return {
    camPos: { x: d, y: 0, z: 0 } as Vec3,
    dir: { x: -Math.cos(psi), y: Math.sin(psi), z: 0 } as Vec3,
  };
}
/** Local angle ψ that gives impact parameter b for a static observer at d (Synge 1966). */
const psiForB = (d: number, b: number) => Math.asin((b * Math.sqrt(1 - 2 / d)) / d);

describe('turning points of the photon orbit equation', () => {
  it('are the three real roots of 2u³ − u² + 1/b², ordered', () => {
    for (const b of [BC * (1 + 1e-6), 6, 10, 50, 1000]) {
      const { u1, u2, u3 } = turningPointRoots(b);
      expect(u1).toBeLessThan(0);
      expect(u2).toBeGreaterThan(0);
      expect(u3).toBeGreaterThan(u2);
      for (const u of [u1, u2, u3]) expect(Math.abs(2 * u ** 3 - u ** 2 + 1 / (b * b))).toBeLessThan(1e-13);
    }
  });

  it('merge at the photon sphere (u = 1/3) as b → b_c', () => {
    const { u2, u3 } = turningPointRoots(BC * (1 + 1e-10));
    expect(u2).toBeCloseTo(1 / 3, 4);
    expect(u3).toBeCloseTo(1 / 3, 4);
  });

  it('give a closest approach ≈ b far away and → 3 M at the critical curve', () => {
    expect(closestApproach(1000)).toBeCloseTo(1000, -1);
    expect(closestApproach(BC * (1 + 1e-9))).toBeCloseTo(3, 3);
  });

  it('refuse b ≤ b_c (those rays are captured)', () => {
    expect(() => turningPointRoots(BC)).toThrow(RangeError);
    expect(() => turningPointRoots(4)).toThrow(RangeError);
  });
});

describe('deflection angle: reference quadrature vs analytic limits (V-05, V-07)', () => {
  it('matches the weak-field series 4/b + (15π/4)/b² to within the next term (128/3)/b³', () => {
    for (const b of [60, 100, 300, 1000, 1e4]) {
      const err = Math.abs(deflectionAngle(b) - deflectionWeakField(b));
      expect(err).toBeLessThan((1.3 * (128 / 3)) / b ** 3 + 1e-12);
    }
  });

  it('reproduces the strong-field logarithm  −ln(b/b_c − 1) + b̄ , b̄ ≈ −0.4002', () => {
    expect(STRONG_FIELD_CONSTANT).toBeCloseTo(-0.4002, 4);
    for (const eps of [1e-3, 1e-5, 1e-7]) {
      const b = BC * (1 + eps);
      expect(Math.abs(deflectionAngle(b) - deflectionStrongField(b))).toBeLessThan(20 * eps);
    }
  });

  it('is monotonically decreasing in b and exceeds 2π (one full loop) just outside the critical curve', () => {
    let previous = Infinity;
    for (const b of [5.2, 5.3, 5.6, 6, 7, 10, 20, 100]) {
      const a = deflectionAngle(b);
      expect(a).toBeLessThan(previous);
      previous = a;
    }
    expect(deflectionAngle(BC * (1 + 1e-4))).toBeGreaterThan(2 * Math.PI);
  });

  it('is converged: doubling the number of Simpson panels changes nothing visible', () => {
    for (const b of [5.3, 8, 40]) expect(Math.abs(deflectionAngle(b, 4000) - deflectionAngle(b, 8000))).toBeLessThan(1e-10);
  });
});

describe('Binet integrator (RK4)', () => {
  it('conserves the first integral w² + u²(1 − 2u) = 1/b² to ≲ 1e-8 over a strongly curved orbit (b = 1.04 b_c)', () => {
    const b = 5.4;
    const u0 = 0.02;
    let u = u0;
    let w = Math.sqrt(1 / (b * b) - u0 * u0 * (1 - 2 * u0));
    const invariant = (uu: number, ww: number) => ww * ww + uu * uu * (1 - 2 * uu);
    const reference = invariant(u, w);
    let worst = 0;
    for (let i = 0; i < 200; i++) {
      [u, w] = binetRk4(u, w, RAY_SETTINGS.dphiMax);
      worst = Math.max(worst, Math.abs(invariant(u, w) - reference));
    }
    expect(worst).toBeLessThan(1e-8);
  });

  it('converges at fourth order: halving the step cuts the error ≈ 16×', () => {
    const b = 8;
    const u0 = 0.01;
    const w0 = Math.sqrt(1 / (b * b) - u0 * u0 * (1 - 2 * u0));
    const run = (h: number) => {
      let u = u0;
      let w = w0;
      const n = Math.round(1.2 / h);
      for (let i = 0; i < n; i++) [u, w] = binetRk4(u, w, h);
      return u;
    };
    const exact = run(1.2 / 4800);
    const e1 = Math.abs(run(0.1) - exact);
    const e2 = Math.abs(run(0.05) - exact);
    expect(e1 / e2).toBeGreaterThan(12);
    expect(e1 / e2).toBeLessThan(20);
  });
});

describe('ray tracer vs the independent quadrature (V-06)', () => {
  const far = 1e6;

  it('reproduces the deflection from the quadrature to ≲ 1e-6 rad for b = 7 … 100 (small exit radius disabled)', () => {
    for (const b of [7, 10, 20, 50, 100]) {
      const { camPos, dir } = inwardRay(far, psiForB(far, b));
      const result = traceRay({ camPos, dir, diskInner: 6, diskOuter: 30, maxSteps: 4000, uExit: 1e-7 });
      expect(result.status).toBe('escaped');
      expect(Math.abs(result.deflection! - deflectionAngle(b))).toBeLessThan(1e-6);
    }
  });

  it('keeps the production exit radius (r = 200 M) accurate to < 3e-4 rad (0.017°)', () => {
    for (const b of [6, 8, 15, 40]) {
      const { camPos, dir } = inwardRay(far, psiForB(far, b));
      const result = traceRay({ camPos, dir, diskInner: 6, diskOuter: 30, maxSteps: 4000 });
      expect(Math.abs(result.deflection! - deflectionAngle(b))).toBeLessThan(3e-4);
    }
  });

  it('follows rays that wind around the photon sphere (up to 1.4 turns) — compared modulo 2π because the tracer reports the angle between two directions', () => {
    const fold = (a: number) => Math.abs(((a + Math.PI) % (2 * Math.PI)) - Math.PI);
    // [distance above the critical curve, tolerance in rad]. Rays this close to b_c amplify rounding by ~e^π per half-turn.
    for (const [eps, tol] of [[1e-1, 1e-6], [1e-2, 1e-6], [1e-3, 1e-5], [1e-4, 1e-4]] as const) {
      const b = BC * (1 + eps);
      const { camPos, dir } = inwardRay(far, psiForB(far, b));
      const result = traceRay({ camPos, dir, diskInner: 6, diskOuter: 30, maxSteps: 4000, uExit: 1e-7 });
      expect(result.status).toBe('escaped');
      expect(Math.abs(result.deflection! - fold(deflectionAngle(b)))).toBeLessThan(tol);
    }
    expect(deflectionAngle(BC * (1 + 1e-3))).toBeGreaterThan(2 * Math.PI); // the ray really did loop once
  });

  it('shows RK4 step-size convergence: dphiMax 0.05 vs 0.0125 agree to < 1e-6 rad', () => {
    for (const b of [6, 9, 30]) {
      const { camPos, dir } = inwardRay(far, psiForB(far, b));
      const a = traceRay({ camPos, dir, diskInner: 6, diskOuter: 30, maxSteps: 8000, uExit: 1e-6 });
      const c = traceRay({ camPos, dir, diskInner: 6, diskOuter: 30, maxSteps: 32000, uExit: 1e-6, dphiMax: 0.0125 });
      expect(Math.abs(a.deflection! - c.deflection!)).toBeLessThan(1e-6);
    }
  });
});

describe('capture and the shadow edge (V-09)', () => {
  /** Smallest local angle that is NOT captured, by bisection on the tracer itself. */
  function shadowFromTracer(d: number): number {
    let lo = 0.0; // captured
    let hi = Math.PI * 0.999; // escapes (or at least is not captured)
    for (let i = 0; i < 60; i++) {
      const mid = 0.5 * (lo + hi);
      const { camPos, dir } = inwardRay(d, mid);
      const r = traceRay({ camPos, dir, diskInner: 6, diskOuter: 30, maxSteps: 3000 });
      if (r.status === 'captured') lo = mid;
      else hi = mid;
    }
    return 0.5 * (lo + hi);
  }

  it('the traced capture boundary equals the closed-form shadow radius at several distances', () => {
    for (const d of [4, 6, 12, 30, 60, 160, 600]) {
      expect(Math.abs(shadowFromTracer(d) - shadowAngularRadius(d))).toBeLessThan(1e-5);
    }
  });

  it('radial rays: inward is captured, outward escapes undeflected', () => {
    const inward = traceRay({ camPos: { x: 60, y: 0, z: 0 }, dir: { x: -1, y: 0, z: 0 }, diskInner: 6, diskOuter: 30, maxSteps: 500 });
    expect(inward.status).toBe('captured');
    const outward = traceRay({ camPos: { x: 60, y: 0, z: 0 }, dir: { x: 1, y: 0, z: 0 }, diskInner: 6, diskOuter: 30, maxSteps: 500 });
    expect(outward.status).toBe('escaped');
    expect(outward.deflection!).toBeLessThan(5e-6); // limited by the 1e-6 clamp on the tangential component
  });

  it('is rejected for an observer on or inside the horizon', () => {
    expect(() => traceRay({ camPos: { x: 2, y: 0, z: 0 }, dir: { x: -1, y: 0, z: 0 }, diskInner: 6, diskOuter: 30, maxSteps: 10 })).toThrow(RangeError);
  });
});

describe('disk-plane crossings', () => {
  const cam: Vec3 = { x: 60 * Math.sin((85 * Math.PI) / 180), y: 60 * Math.cos((85 * Math.PI) / 180), z: 0 };
  const forward: Vec3 = { x: -cam.x / 60, y: -cam.y / 60, z: 0 };
  const right: Vec3 = { x: 0, y: 0, z: -1 };
  const up: Vec3 = { x: -Math.cos((85 * Math.PI) / 180), y: Math.sin((85 * Math.PI) / 180), z: 0 };
  const rayAt = (ax: number, ay: number): Vec3 => {
    const d = { x: forward.x + ax * right.x + ay * up.x, y: forward.y + ax * right.y + ay * up.y, z: forward.z + ax * right.z + ay * up.z };
    const n = Math.hypot(d.x, d.y, d.z);
    return { x: d.x / n, y: d.y / n, z: d.z / n };
  };

  it('every recorded crossing lies exactly in the plane y = 0', () => {
    let count = 0;
    for (let i = -20; i <= 20; i++) {
      for (let j = -20; j <= 20; j++) {
        const result = traceRay({ camPos: cam, dir: rayAt(i * 0.006, j * 0.006), diskInner: 6, diskOuter: 30, maxSteps: 600 });
        for (const c of result.crossings) {
          expect(Math.abs(c.position.y)).toBeLessThan(1e-9 * c.radius + 1e-12);
          expect(Math.hypot(c.position.x, c.position.z)).toBeCloseTo(c.radius, 9);
          count += 1;
        }
      }
    }
    expect(count).toBeGreaterThan(100);
  });

  it('crossing radii are step-size independent (dphiMax 0.05 vs 0.0125 agree to 1e-6 relative)', () => {
    for (const [ax, ay] of [[0.02, -0.01], [-0.05, 0.0], [0.0, 0.03], [0.1, -0.004]] as const) {
      const a = traceRay({ camPos: cam, dir: rayAt(ax, ay), diskInner: 6, diskOuter: 30, maxSteps: 2000 });
      const b = traceRay({ camPos: cam, dir: rayAt(ax, ay), diskInner: 6, diskOuter: 30, maxSteps: 8000, dphiMax: 0.0125 });
      expect(a.crossings.length).toBe(b.crossings.length);
      a.crossings.forEach((c, k) => expect(Math.abs(c.radius - b.crossings[k]!.radius) / c.radius).toBeLessThan(1e-6));
    }
  });

  it('edge-on views show a second (lensed) image of the disk: some rays cross the plane more than once', () => {
    let multi = 0;
    for (let j = -30; j <= 30; j++) {
      const result = traceRay({ camPos: cam, dir: rayAt(0.0, j * 0.003 - 0.0), diskInner: 6, diskOuter: 30, maxSteps: 600 });
      if (result.crossings.length >= 2) multi += 1;
    }
    expect(multi).toBeGreaterThan(3);
  });

  it('the photon angular momentum has the sign of the disk rotation for the first image: left of the camera approaches (λ > 0)', () => {
    let agree = 0;
    let total = 0;
    for (let i = -25; i <= 25; i++) {
      for (let j = -10; j <= 10; j++) {
        const result = traceRay({ camPos: cam, dir: rayAt(i * 0.01, j * 0.004), diskInner: 6, diskOuter: 30, maxSteps: 600 });
        const first = result.crossings[0];
        if (!first || !first.inDisk) continue;
        total += 1;
        // Camera 'right' is −Z, so the left side of the image is +Z; the disk rotates about +Y.
        if (Math.sign(first.position.z) === Math.sign(first.lambda)) agree += 1;
      }
    }
    expect(total).toBeGreaterThan(50);
    expect(agree / total).toBeGreaterThan(0.97);
  });

  it('an observer exactly in the disk plane does not record a crossing at its own position', () => {
    const result = traceRay({ camPos: { x: 20, y: 0, z: 0 }, dir: { x: -0.9, y: 0.1, z: 0.42 }, diskInner: 6, diskOuter: 30, maxSteps: 300 });
    expect(result.crossings.every((c) => Math.abs(c.radius - 20) > 1e-6)).toBe(true);
  });
});
