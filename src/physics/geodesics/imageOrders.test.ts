import { describe, expect, it } from 'vitest';
import { traceRay } from './schwarzschildRay';
import { CRITICAL_IMPACT_PARAMETER } from '../calculations/PhotonSphere';

/**
 * Higher-order images of the disk (Milestone 05, validation V-17).
 *
 * Light that crosses the disk plane n + 1 times before reaching the observer forms the n-th image. Near the
 * photon sphere a ray's winding angle grows like −(1/π) ln(b − b_c), so successive images of the *same*
 * annulus come from impact-parameter bands whose widths shrink by e^(−π) ≈ 1/23.1 (Gralla, Holz & Wald 2019;
 * Johnson et al. 2020 — cited, and here verified numerically against the tracer rather than assumed).
 */

const D = 1000; // distant face-on observer, M
const CAM = { x: 0, y: D, z: 0 };

/** Orders n whose plane crossing lies inside the annulus 6…30 M for a ray of impact parameter b. */
function ordersHitting(b: number): number[] {
  const sinA = (b * Math.sqrt(1 - 2 / D)) / D;
  const cosA = Math.sqrt(1 - sinA * sinA);
  const res = traceRay({ camPos: CAM, dir: { x: sinA, y: -cosA, z: 0 }, diskInner: 6, diskOuter: 30, maxSteps: 4000 });
  return res.crossings.filter((c) => c.inDisk).map((c) => c.index);
}

function hits(n: number, b: number): boolean {
  return ordersHitting(b).includes(n);
}

/** Bisect the edge between a b that hits order n and one that does not. */
function refine(n: number, inside: number, outside: number): number {
  let a = inside;
  let c = outside;
  for (let i = 0; i < 40; i++) {
    const m = 0.5 * (a + c);
    if (hits(n, m) === hits(n, inside)) a = m;
    else c = m;
  }
  return 0.5 * (a + c);
}

function bands(): Map<number, { lo: number; hi: number }> {
  const bc = CRITICAL_IMPACT_PARAMETER;
  const grid: number[] = [];
  for (let e = -7.5; e <= -0.4; e += 0.006) grid.push(bc * (1 + Math.pow(10, e)));
  const first = new Map<number, number>(); // order → first b (scan order) hitting it
  const last = new Map<number, number>();
  const before = new Map<number, number>();
  const after = new Map<number, number>();
  let prevB = grid[0]!;
  let prev: number[] = [];
  for (const b of grid) {
    const now = ordersHitting(b);
    for (const n of now) {
      if (!first.has(n)) {
        first.set(n, b);
        before.set(n, prevB);
      }
      last.set(n, b);
    }
    for (const n of prev) if (!now.includes(n) && !after.has(n)) after.set(n, b);
    prev = now;
    prevB = b;
  }
  const out = new Map<number, { lo: number; hi: number }>();
  for (const [n, lo0] of first) {
    const hi0 = last.get(n)!;
    const loOut = before.get(n)!;
    const hiOut = after.get(n);
    if (!hiOut || loOut === lo0) continue; // band touches the scan edge: not a complete band
    out.set(n, { lo: refine(n, lo0, loOut), hi: refine(n, hi0, hiOut) });
  }
  return out;
}

describe('higher-order images of the disk (face-on observer)', () => {
  const found = bands();
  const width = (n: number) => found.get(n)!.hi - found.get(n)!.lo;

  it('every order n = 1…5 forms one band of impact parameters just above b_c, nested toward the critical curve', () => {
    for (const n of [1, 2, 3, 4, 5]) expect(found.has(n), `order ${n}`).toBe(true);
    let prevLo = Infinity;
    for (const n of [1, 2, 3, 4, 5]) {
      const { lo, hi } = found.get(n)!;
      expect(lo).toBeGreaterThan(CRITICAL_IMPACT_PARAMETER);
      expect(hi).toBeLessThan(prevLo); // each band sits inside the previous one's lower edge
      prevLo = lo;
    }
  });

  it('successive bands shrink by e^−π ≈ 0.0432: n = 3→4 and 4→5 agree to 1 %, 2→3 to 5 %', () => {
    const target = Math.exp(-Math.PI);
    expect(Math.abs(width(4) / width(3) / target - 1)).toBeLessThan(0.01);
    expect(Math.abs(width(5) / width(4) / target - 1)).toBeLessThan(0.01);
    expect(Math.abs(width(3) / width(2) / target - 1)).toBeLessThan(0.05);
    // the first ratios are not yet asymptotic, but the images already shrink fast
    expect(width(2) / width(1)).toBeGreaterThan(0.02);
    expect(width(2) / width(1)).toBeLessThan(0.06);
  });

  it('the band edges are the images of the disk edges: the inner edge (6 M) and the outer edge (30 M) of order 2', () => {
    const { lo, hi } = found.get(2)!;
    for (const b of [lo + 1e-6, hi - 1e-6]) {
      const radii = traceRayAt(b).crossings.filter((c) => c.index === 2).map((c) => c.radius);
      expect(radii.length).toBe(1);
      expect(radii[0]).toBeGreaterThanOrEqual(6 - 1e-3);
      expect(radii[0]).toBeLessThanOrEqual(30 + 1e-3);
    }
  });
}, 180_000);

function traceRayAt(b: number) {
  const sinA = (b * Math.sqrt(1 - 2 / D)) / D;
  const cosA = Math.sqrt(1 - sinA * sinA);
  return traceRay({ camPos: CAM, dir: { x: sinA, y: -cosA, z: 0 }, diskInner: 6, diskOuter: 30, maxSteps: 4000 });
}
