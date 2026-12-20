import { describe, expect, it } from 'vitest';
import { orbitBasis, orbitPosition } from '../../camera/orbitMath';
import { CRITICAL_IMPACT_PARAMETER } from './PhotonSphere';
import { kerrShadowPoints, kerrShadowTable, meanShadowRadius, type ShadowBasis } from './KerrShadow';
import { traceKerrRay } from '../geodesics/kerrRay';

function basisFor(view: { distance: number; polar: number; azimuth: number }): ShadowBasis {
  const camera = { ...view, shiftX: 0, shiftY: 0 };
  const b = orbitBasis(camera);
  return { camPos: orbitPosition(camera), right: b.right, up: b.up, forward: b.forward };
}

/** View direction at angle rho from the line of sight, in the picture-plane direction psi. */
function direction(b: ShadowBasis, rho: number, psi: number) {
  const s = Math.sin(rho);
  const c = Math.cos(rho);
  return {
    x: c * b.forward.x + s * (Math.cos(psi) * b.right.x + Math.sin(psi) * b.up.x),
    y: c * b.forward.y + s * (Math.cos(psi) * b.right.y + Math.sin(psi) * b.up.y),
    z: c * b.forward.z + s * (Math.cos(psi) * b.right.z + Math.sin(psi) * b.up.z),
  };
}

/** Angular radius at which the traced ray changes from captured to escaping, found by bisection. */
function tracedCriticalRho(b: ShadowBasis, a: number, psi: number, guess: number): number {
  let lo = guess * 0.8; // captured
  let hi = guess * 1.2; // escapes
  for (let i = 0; i < 40; i++) {
    const mid = 0.5 * (lo + hi);
    const r = traceKerrRay({ camPos: b.camPos, dir: direction(b, mid, psi), spin: a, diskInner: 1, diskOuter: 100, maxSteps: 30000 });
    if (r.status === 'captured') lo = mid;
    else hi = mid; // escaped, or still winding after 30 000 steps: closer to critical than anything useful
  }
  return 0.5 * (lo + hi);
}

describe('Kerr shadow edge (Bardeen 1973)', () => {
  it('is the Schwarzschild circle at a = 0 with angular radius asin(3√3 √(1 − 2/r) / r)', () => {
    const b = basisFor({ distance: 30, polar: 1.1, azimuth: 0.2 });
    const pts = kerrShadowPoints(b, 0, 64);
    const expected = Math.asin((CRITICAL_IMPACT_PARAMETER / 30) * Math.sqrt(1 - 2 / 30));
    for (const p of pts) expect(p.rho).toBeCloseTo(expected, 12);
  });

  it('far away it matches Bardeen\u2019s celestial coordinates: for a face-on view of a = 0.9 the edge is a circle of radius ≈ 5.1 M · (1/r)', () => {
    // face-on (polar → 0): the shadow is circular; its radius for a = 0.9 is about 4.75…5.2 M, between the spherical-orbit bounds
    const b = basisFor({ distance: 1000, polar: 1e-3, azimuth: 0 });
    const rho = kerrShadowTable(b, 0.9, 32);
    const radii = Array.from(rho).map((x) => x * 1000);
    const mean = radii.reduce((s, x) => s + x, 0) / radii.length;
    expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(0.02 * mean); // circular
    expect(mean).toBeGreaterThan(4.6);
    expect(mean).toBeLessThan(5.3);
  });

  it('shrinks and shifts with spin: the prograde side (disk approaching) is flattened, the retrograde side is not', () => {
    const b = basisFor({ distance: 1000, polar: Math.PI / 2 - 1e-3, azimuth: 0 }); // edge-on
    const table = kerrShadowTable(b, 0.998, 64);
    // ψ = 0 is the camera's right; the extent along ±right differs, and the whole shadow is displaced
    const k0 = 32; // ψ = 0
    const kPi = 0; // ψ = −π
    const right = table[k0]! * 1000;
    const left = table[kPi]! * 1000;
    expect(Math.abs(right - left)).toBeGreaterThan(1.5); // a = 0.998: one edge near 2 M from the centre, the other near 7 M
    // vertical extent (±up) is about 5 M for a distant observer in the equatorial plane
    const up = table[48]! * 1000;
    const down = table[16]! * 1000;
    expect(up).toBeCloseTo(down, 1);
    expect(up).toBeGreaterThan(4.5);
    expect(up).toBeLessThan(5.6);
  });

  it('the production tracer\u2019s capture boundary lies on the analytic curve (V-13): relative deviation < 2e-5', () => {
    let worst = 0;
    let n = 0;
    for (const [a, view] of [
      [0.5, { distance: 40, polar: 1.2, azimuth: 0.3 }],
      [0.9, { distance: 60, polar: 0.9, azimuth: 2.0 }],
      [0.998, { distance: 40, polar: 1.45, azimuth: 4.0 }],
      [-0.9, { distance: 40, polar: 1.0, azimuth: 1.0 }],
    ] as const) {
      const b = basisFor(view);
      const pts = kerrShadowPoints(b, a, 600).sort((p, q) => p.psi - q.psi);
      for (let i = 20; i < pts.length - 20; i += Math.floor(pts.length / 9)) {
        const p = pts[i]!;
        const rho = tracedCriticalRho(b, a, p.psi, p.rho);
        worst = Math.max(worst, Math.abs(rho - p.rho) / p.rho);
        n += 1;
      }
    }
    console.log(`traced shadow edge vs Bardeen: ${n} directions, worst relative deviation ${worst.toExponential(2)}`);
    expect(n).toBeGreaterThan(30);
    expect(worst).toBeLessThan(2e-5);
  }, 240_000);

  it('the table interpolation reproduces the curve (max error < 2e-4 of the radius)', () => {
    const b = basisFor({ distance: 40, polar: 1.2, azimuth: 0.3 });
    const table = kerrShadowTable(b, 0.9, 128);
    const pts = kerrShadowPoints(b, 0.9, 4000);
    let worst = 0;
    for (const p of pts) {
      const f = ((p.psi + Math.PI) / (2 * Math.PI)) * 128;
      const k = Math.floor(f) % 128;
      const t = f - Math.floor(f);
      const interp = table[k]! * (1 - t) + table[(k + 1) % 128]! * t;
      worst = Math.max(worst, Math.abs(interp - p.rho) / p.rho);
    }
    expect(worst).toBeLessThan(2e-4);
    expect(meanShadowRadius(table)).toBeGreaterThan(0);
  });
});
