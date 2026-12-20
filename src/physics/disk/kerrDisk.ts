/**
 * Thin accretion disk around a Kerr black hole (Novikov & Thorne 1973; Page & Thorne 1974), M = Ṁ = 1.
 *
 * Gas on circular equatorial geodesics (Kerr.ts) spirals down to the ISCO, where the torque vanishes. Conservation of
 * rest mass, energy and angular momentum gives the flux (energy per unit proper time and area, in the gas frame):
 *
 *     F(r) = (−Ω′ / (4π r)) · (E − ΩL)⁻² · ∫ from r_isco to r of (E − ΩL) L′ dr        (e^{ν+ψ+μ} = r on the equator)
 *
 * and the gas temperature follows from F = σT⁴. For a = 0 this is the closed form of novikovThorne.ts (tested).
 * Here the integral is done numerically in float64; the shader reads a table. Three independent checks are in the
 * tests: the closed form of Page & Thorne (1974, eq. 15n) in x = √r, the Schwarzschild limit, and
 * energy conservation 4π ∫ r E F dr = 1 − E_isco (the disk radiates exactly the binding energy released).
 */

import {
  circularOrbitAngularMomentum,
  circularOrbitEnergy,
  circularOrbitOmega,
  circularOrbitUt,
  iscoRadius,
  zamoFrame,
} from '../calculations/Kerr';

/** dL/dr of circular orbits, by a 4th-order central difference. */
function dLdr(r: number, a: number): number {
  const h = 1e-3 * Math.max(r - 0.5, 0.2);
  const L = (x: number) => circularOrbitAngularMomentum(x, a);
  return (-L(r + 2 * h) + 8 * L(r + h) - 8 * L(r - h) + L(r - 2 * h)) / (12 * h);
}

/** ∫ (E − ΩL) L′ dr from the ISCO to r (composite Simpson). */
export function kerrFluxIntegral(r: number, a: number, panels = 600): number {
  const risco = iscoRadius(a);
  if (r <= risco) return 0;
  // the integrand ∝ (x − x_isco) near the ISCO and the very first node sits on a 0/0 of E,L only for a → 1: stay a hair outside
  const lo = risco + 1e-9 * Math.max(1, risco);
  const f = (x: number) => (circularOrbitEnergy(x, a) - circularOrbitOmega(x, a) * circularOrbitAngularMomentum(x, a)) * dLdr(x, a);
  const n = panels % 2 === 0 ? panels : panels + 1;
  const h = (r - lo) / n;
  let sum = f(lo) + f(r);
  for (let i = 1; i < n; i++) sum += f(lo + i * h) * (i % 2 === 0 ? 2 : 4);
  return (sum * h) / 3;
}

/** Flux F(r) for Ṁ = M = 1. Zero at and inside the ISCO. */
export function kerrFlux(r: number, a: number, panels = 600): number {
  const risco = iscoRadius(a);
  if (r <= risco) return 0;
  const om = circularOrbitOmega(r, a);
  const dOm = -1.5 * Math.sqrt(r) * om * om; // dΩ/dr
  const ep = circularOrbitEnergy(r, a) - om * circularOrbitAngularMomentum(r, a);
  return (-dOm / (4 * Math.PI * r)) * (kerrFluxIntegral(r, a, panels) / (ep * ep));
}

/**
 * The closed form of Page & Thorne (1974, eq. 15n), valid for a ≠ 0 and a ≠ ±1, in the notation
 * x = √r, x₀ = √r_isco, with the three roots x₁, x₂, x₃ of x³ − 3x + 2a = 0:
 *
 *     F = (3/(8π r)) · B(x) / (x² (x³ − 3x + 2a)),
 *     B = x − x₀ − (3/2) a ln(x/x₀) − Σ_i  3 (x_i − a)² / (x_i (x_i − x_j)(x_i − x_k)) · ln((x − x_i)/(x₀ − x_i)).
 *
 * Only prograde orbits are covered by the published formula; the tests use a > 0 and recover a < 0 by the symmetry
 * (retrograde gas in a hole of spin a is the same as prograde gas for spin −a, mirrored).
 */
export function kerrFluxClosedForm(r: number, a: number): number {
  const risco = iscoRadius(a);
  if (r <= risco) return 0;
  const x = Math.sqrt(r);
  const x0 = Math.sqrt(risco);
  const t = Math.acos(a) / 3;
  const x1 = 2 * Math.cos(t - Math.PI / 3);
  const x2 = 2 * Math.cos(t + Math.PI / 3);
  const x3 = -2 * Math.cos(t);
  const term = (xi: number, xj: number, xk: number) =>
    ((3 * (xi - a) * (xi - a)) / (xi * (xi - xj) * (xi - xk))) * Math.log((x - xi) / (x0 - xi));
  const bracket = x - x0 - 1.5 * a * Math.log(x / x0) - term(x1, x2, x3) - term(x2, x1, x3) - term(x3, x1, x2);
  return ((3 / (8 * Math.PI * r)) * bracket) / (x * x * (x * x * x - 3 * x + 2 * a));
}

/** Radius of the flux maximum (golden-section search on the numerical flux). */
export function kerrFluxPeak(a: number): { radius: number; flux: number } {
  const risco = iscoRadius(a);
  let lo = risco + 0.005;
  let hi = risco + 40;
  const phi = (Math.sqrt(5) - 1) / 2;
  let c = hi - phi * (hi - lo);
  let d = lo + phi * (hi - lo);
  for (let i = 0; i < 120; i++) {
    if (kerrFlux(c, a, 300) > kerrFlux(d, a, 300)) hi = d;
    else lo = c;
    c = hi - phi * (hi - lo);
    d = lo + phi * (hi - lo);
  }
  const radius = (lo + hi) / 2;
  return { radius, flux: kerrFlux(radius, a) };
}

// ── table for the shader ─────────────────────────────────────────────────────────────────────────

/** Table entries (the shader stores them as 32 vec4). */
export const KERR_FLUX_TABLE_SIZE = 128;
/** Outer radius the table covers, M. */
export const KERR_FLUX_TABLE_R_MAX = 46;

/**
 * The table is indexed by s = √((r − r_isco)/(r_max − r_isco)), uniform in s: F rises like (r − r_isco)² from the
 * ISCO, so ln q = ln[F/(F_max (r − r_isco)²)] changes fastest next to it, and √ puts the nodes there. The
 * shader rebuilds F = exp(ln q) · (r − r_isco)².
 */
export function kerrFluxNodeRadius(i: number, a: number): number {
  const risco = iscoRadius(a);
  const s = i / (KERR_FLUX_TABLE_SIZE - 1);
  return risco + s * s * (KERR_FLUX_TABLE_R_MAX - risco);
}

export interface KerrFluxTable {
  /** ln q at the nodes. */
  lnQ: Float64Array;
  /** F_max for this spin (Ṁ = M = 1), for normalising. */
  fluxMax: number;
}

/** Reference build: one numerical integral per node (≈ 80 ms). The tests compare it with the fast build below. */
export function buildKerrFluxTableReference(a: number): KerrFluxTable {
  const risco = iscoRadius(a);
  const peak = kerrFluxPeak(a);
  const lnQ = new Float64Array(KERR_FLUX_TABLE_SIZE);
  const q = (r: number) => kerrFlux(r, a) / (peak.flux * (r - risco) * (r - risco));
  for (let i = 1; i < KERR_FLUX_TABLE_SIZE; i++) lnQ[i] = Math.log(q(kerrFluxNodeRadius(i, a)));
  // node 0 sits on the 0/0 limit of q: extrapolate ln q to the ISCO from the next three nodes (quadratic in s²)
  lnQ[0] = 3 * lnQ[1]! - 3 * lnQ[2]! + lnQ[3]!;
  return { lnQ, fluxMax: peak.flux };
}

/**
 * The table used by the app, built with ONE cumulative integral over the nodes instead of one integral per node, so it
 * can be rebuilt every frame while the spin slider is dragged (≈ 1 ms). The integral ∫ (E − ΩL) L′ dr is taken over
 * the node intervals with Simpson's rule in s (r = r_isco + s² (r_max − r_isco), dr = 2 s (r_max − r_isco) ds, so the
 * integrand is smooth), 6 sub-intervals per node interval; F_max comes from a parabola through the largest node.
 */
export function buildKerrFluxTable(a: number): KerrFluxTable {
  const n = KERR_FLUX_TABLE_SIZE;
  const risco = iscoRadius(a);
  const span = KERR_FLUX_TABLE_R_MAX - risco;
  const SUB = 6; // Simpson sub-intervals per node interval (even)
  const integrand = (sNode: number) => {
    const r = risco + sNode * sNode * span;
    if (sNode <= 0) return 0;
    const om = circularOrbitOmega(r, a);
    const ep = circularOrbitEnergy(r, a) - om * circularOrbitAngularMomentum(r, a);
    return ep * dLdr(r, a) * 2 * sNode * span;
  };
  const cum = new Float64Array(n); // ∫ from the ISCO to node i
  const ds = 1 / (n - 1);
  for (let i = 1; i < n; i++) {
    const s0 = (i - 1) * ds;
    const h = ds / SUB;
    let sum = integrand(s0) + integrand(s0 + ds);
    for (let k = 1; k < SUB; k++) sum += integrand(s0 + k * h) * (k % 2 === 0 ? 2 : 4);
    cum[i] = cum[i - 1]! + (sum * h) / 3;
  }
  const flux = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    const r = risco + (i * ds) ** 2 * span;
    const om = circularOrbitOmega(r, a);
    const dOm = -1.5 * Math.sqrt(r) * om * om;
    const ep = circularOrbitEnergy(r, a) - om * circularOrbitAngularMomentum(r, a);
    flux[i] = (-dOm / (4 * Math.PI * r)) * (cum[i]! / (ep * ep));
  }
  // the largest node and its neighbours: parabola through (s, F) for F_max
  let best = 1;
  for (let i = 2; i < n - 1; i++) if (flux[i]! > flux[best]!) best = i;
  const y0 = flux[best - 1]!;
  const y1 = flux[best]!;
  const y2 = flux[best + 1]!;
  const denom = y0 - 2 * y1 + y2;
  const offset = denom !== 0 ? (0.5 * (y0 - y2)) / denom : 0;
  const fluxMax = y1 - 0.25 * (y0 - y2) * offset;
  const lnQ = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    const x = (i * ds) ** 2 * span;
    lnQ[i] = Math.log(flux[i]! / (fluxMax * x * x));
  }
  lnQ[0] = 3 * lnQ[1]! - 3 * lnQ[2]! + lnQ[3]!;
  return { lnQ, fluxMax };
}

/** CPU twin of the shader's lookup: F/F_max from the table by linear interpolation of ln q in s = √x. */
export function kerrRelativeFluxFromTable(table: ArrayLike<number>, r: number, a: number): number {
  const risco = iscoRadius(a);
  const x = r - risco;
  if (x <= 0) return 0;
  const s = Math.min(Math.max(Math.sqrt(x / (KERR_FLUX_TABLE_R_MAX - risco)) * (KERR_FLUX_TABLE_SIZE - 1), 0), KERR_FLUX_TABLE_SIZE - 1 - 1e-4);
  const i = Math.floor(s);
  const f = s - i;
  return Math.exp(table[i]! * (1 - f) + table[i + 1]! * f) * x * x;
}

// ── observed frequency ratio and brightness matching ─────────────────────────────────────────────

/**
 * Frequency ratio g = ν_observed/ν_emitted for gas on a circular equatorial orbit (radius r, moving in +φ) and a
 * photon with λ = L_z/E, seen by a locally non-rotating observer at (r_o, μ_o):
 *
 *     g = [(1 − ω_o λ)/α_o] / [u^t (1 − Ω λ)].
 *
 * At a = 0 this is the Schwarzschild expression of thinDisk.ts / [ (1−2/d)^{−1/2} √(1−3/r) / (1 − Ωλ) ].
 */
export function kerrDiskGFactor(r: number, lambda: number, a: number, observerRadius: number, observerMu: number): number {
  const z = zamoFrame(observerRadius, observerMu, a);
  return ((1 - z.omega * lambda) / z.alpha) / (circularOrbitUt(r, a) * (1 - circularOrbitOmega(r, a) * lambda));
}

/**
 * Brightness gain that keeps the disk-integrated surface brightness ∫ (T/T_max)⁴ r dr over [r_isco, rOut] equal to the
 * Newtonian-limit profile's, so that switching profile (or spin) changes the *shape* of the disk, not its exposure.
 * For a = 0 and rOut = 30 this is novikovThorne.ts's RELATIVISTIC_BRIGHTNESS_GAIN (0.736).
 */
export function kerrEqualLuminosityGain(a: number, rOut = 30, table: KerrFluxTable = buildKerrFluxTable(a)): number {
  const risco = iscoRadius(a);
  const newtonian = (r: number) => {
    const x = r / risco;
    const prof = (y: number) => Math.pow(y, -0.75) * Math.pow(Math.max(1 - 1 / Math.sqrt(y), 0), 0.25);
    const peakX = 49 / 36;
    return Math.pow(prof(x) / prof(peakX), 4);
  };
  const relFlux = (r: number) => kerrRelativeFluxFromTable(table.lnQ, r, a);
  const integrate = (f: (r: number) => number) => {
    // substitute r = r_isco + t² to resolve the quadratic start
    const n = 1200;
    const tMax = Math.sqrt(rOut - risco);
    const h = tMax / n;
    let sum = 0;
    for (let i = 0; i <= n; i++) {
      const t = i * h;
      const r = risco + t * t;
      const w = i === 0 || i === n ? 1 : i % 2 === 0 ? 2 : 4;
      sum += w * f(r) * r * 2 * t;
    }
    return (sum * h) / 3;
  };
  return integrate(newtonian) / integrate(relFlux);
}
