import { circularOrbitSpecificAngularMomentum, circularOrbitSpecificEnergy, ISCO_RADIUS } from '../calculations/ISCO';
import { circularOrbitAngularVelocity } from '../calculations/ISCO';

/**
 * Relativistic thin-disk flux for a Schwarzschild hole (Novikov & Thorne 1973; Page & Thorne 1974).
 *
 * Units: G = c = M = 1, accretion rate Ṁ = 1 (only the *shape* matters for the picture).
 * Gas spirals through circular geodesics down to the ISCO and the torque vanishes there ("zero-torque inner
 * edge"). Conservation of rest mass, energy and angular momentum then gives the local flux (energy per unit
 * proper time and area, in the gas frame)
 *
 *     F(r) = Ṁ/(4π√−g) · (−Ω′)/(E − ΩL)² · ∫ from r_isco to r of (E − ΩL) L′ dr,      √−g = r
 *
 * and the gas temperature follows from F = σT⁴ (optically thick: the disk radiates as a blackbody).
 *
 * For Schwarzschild, E − ΩL = √(1 − 3/r) and L′ = (r − 6)/(2 (r − 3)^{3/2}), and the integral has a closed
 * form (substitute s = √r):
 *
 *     I(r) = [ s − (√3/2) ln((s − √3)/(s + √3)) ] from s = √6 to s = √r
 *     F(r) = (3/8π) · I(r) / ( r^{5/2} (r − 3) )
 *
 * `pageThorneFluxQuadrature` evaluates the general formula numerically from E, L, Ω alone, as an independent
 * check of the closed form. Compared with the Newtonian-limit profile used until Milestone 04,
 * F_N = (3/8π r³)(1 − √(6/r)), the relativistic flux vanishes like (r − 6)² at the ISCO (not linearly) and
 * peaks further out (≈ 9.5 M instead of 8.2 M). Far away both fall as r⁻³; the relativistic one is
 * (3/8π r³)(1 − C/√r + O(1/r)) with C = √6 − (√3/2) ln((√6−√3)/(√6+√3)) ≈ 3.976, larger than the Newtonian
 * √6 because the gas reaches the ISCO carrying the relativistic angular momentum 2√3 M, not √(6M·M).
 */


const SQRT3 = Math.sqrt(3);
const SQRT6 = Math.sqrt(6);

/** The constant C above: the flux deficit coefficient at large radius. */
export const FLUX_ASYMPTOTIC_COEFFICIENT = SQRT6 - (SQRT3 / 2) * Math.log((SQRT6 - SQRT3) / (SQRT6 + SQRT3));

/** ∫ (E − ΩL) L′ dr from the ISCO to r, closed form. */
export function pageThorneIntegral(r: number): number {
  if (r <= ISCO_RADIUS) return 0;
  const antiderivative = (s: number) => s - (SQRT3 / 2) * Math.log((s - SQRT3) / (s + SQRT3));
  const x = r - ISCO_RADIUS;
  // Right at the edge the two terms nearly cancel; use the series I ≈ x²/(12√6) · (1 + O(x)).
  if (x < 1e-5) return (x * x) / (12 * SQRT6);
  return antiderivative(Math.sqrt(r)) - antiderivative(SQRT6);
}

/** Flux F(r) for Ṁ = M = 1, closed form. Zero at and inside the ISCO. */
export function pageThorneFlux(r: number): number {
  if (r <= ISCO_RADIUS) return 0;
  return ((3 / (8 * Math.PI)) * pageThorneIntegral(r)) / (Math.pow(r, 2.5) * (r - 3));
}

/**
 * The same flux straight from the general formula: E, L, Ω of circular orbits (from ISCO.ts), their
 * derivatives by central differences and Simpson quadrature. Shares nothing with the closed form above.
 */
export function pageThorneFluxQuadrature(r: number, panels = 4000): number {
  if (r <= ISCO_RADIUS) return 0;
  const E = circularOrbitSpecificEnergy;
  const L = circularOrbitSpecificAngularMomentum;
  const Om = circularOrbitAngularVelocity;
  const dL = (x: number) => {
    const h = 1e-5 * x;
    return (L(x + h) - L(x - h)) / (2 * h);
  };
  const dOm = (x: number) => {
    const h = 1e-5 * x;
    return (Om(x + h) - Om(x - h)) / (2 * h);
  };
  const integrand = (x: number) => (E(x) - Om(x) * L(x)) * dL(x);
  const n = panels % 2 === 0 ? panels : panels + 1;
  const h = (r - ISCO_RADIUS) / n;
  let sum = integrand(ISCO_RADIUS + 1e-9) + integrand(r);
  for (let i = 1; i < n; i++) sum += integrand(ISCO_RADIUS + i * h) * (i % 2 === 0 ? 2 : 4);
  const integral = (sum * h) / 3;
  const ep = E(r) - Om(r) * L(r);
  return (-dOm(r) / (4 * Math.PI * r)) * (integral / (ep * ep));
}

/** Radius of the flux maximum (golden-section search). */
export function findFluxPeak(): { radius: number; flux: number } {
  let lo = ISCO_RADIUS + 0.01;
  let hi = 30;
  const phi = (Math.sqrt(5) - 1) / 2;
  let a = hi - phi * (hi - lo);
  let b = lo + phi * (hi - lo);
  for (let i = 0; i < 200; i++) {
    if (pageThorneFlux(a) > pageThorneFlux(b)) {
      hi = b;
    } else {
      lo = a;
    }
    a = hi - phi * (hi - lo);
    b = lo + phi * (hi - lo);
  }
  const radius = (lo + hi) / 2;
  return { radius, flux: pageThorneFlux(radius) };
}

export const FLUX_PEAK = findFluxPeak();

/** F(r) / F_max, in [0, 1]. */
export function relativeFlux(r: number): number {
  return pageThorneFlux(r) / FLUX_PEAK.flux;
}

/** Gas temperature relative to its maximum: (F / F_max)^{1/4}. */
export function relativeTemperature(r: number): number {
  return Math.pow(Math.max(relativeFlux(r), 0), 0.25);
}

// ── table for the shader ─────────────────────────────────────────────────────────────────────────
//
// F vanishes like (r − 6)² and then falls like r⁻³, so a plain table of F would be badly interpolated. The table
// holds ln q with q(r) = F(r) / (F_max (r − 6)²) — close to a straight line in r — and the shader rebuilds
// F = exp(ln q) · (r − 6)².

/** Number of table entries (the shader stores them as 32 vec4). */
export const FLUX_TABLE_SIZE = 128;
/** Outer radius the table covers, M (the disk-size slider stops at 40 M). */
export const FLUX_TABLE_R_MAX = 46;

/** q(r) = F/(F_max (r − 6)²), exact (the limit r → 6 is taken analytically). */
export function fluxQuotient(r: number): number {
  const x = r - ISCO_RADIUS;
  if (x < 1e-5) {
    // F ≈ (3/8π) · x²/(12√6) / (6^{5/2} · 3)
    return ((3 / (8 * Math.PI)) * (1 / (12 * SQRT6))) / (Math.pow(6, 2.5) * 3) / FLUX_PEAK.flux;
  }
  return relativeFlux(r) / (x * x);
}

export function buildFluxTable(): Float64Array {
  const t = new Float64Array(FLUX_TABLE_SIZE);
  for (let i = 0; i < FLUX_TABLE_SIZE; i++) {
    t[i] = Math.log(fluxQuotient(ISCO_RADIUS + (i * (FLUX_TABLE_R_MAX - ISCO_RADIUS)) / (FLUX_TABLE_SIZE - 1)));
  }
  return t;
}

/** CPU twin of the shader's lookup: F/F_max from the table by linear interpolation of ln q. */
export function relativeFluxFromTable(table: ArrayLike<number>, r: number): number {
  const x = r - ISCO_RADIUS;
  if (x <= 0) return 0;
  const s = Math.min(Math.max((x * (FLUX_TABLE_SIZE - 1)) / (FLUX_TABLE_R_MAX - ISCO_RADIUS), 0), FLUX_TABLE_SIZE - 1 - 1e-4);
  const i = Math.floor(s);
  const f = s - i;
  const lnq = table[i]! * (1 - f) + table[i + 1]! * f;
  return Math.exp(lnq) * x * x;
}

/**
 * Both profiles are normalised to their own peak, but the relativistic one is broader, so the disk would look
 * brighter overall. This gain scales its brightness so that the disk-integrated surface brightness
 * ∫ (T/T_max)⁴ r dr over the default annulus (6…30 M) equals that of the Newtonian-limit profile: switching
 * profile then changes the *shape* of the disk, not its overall exposure.
 */
export function equalLuminosityGain(rOut = 30, panels = 2000): number {
  const newtonian = (r: number) => {
    const x = r / ISCO_RADIUS;
    return Math.pow(diskProfileNewtonian(x), 4);
  };
  const integrate = (f: (r: number) => number) => {
    const h = (rOut - ISCO_RADIUS) / panels;
    let sum = f(ISCO_RADIUS) * ISCO_RADIUS + f(rOut) * rOut;
    for (let i = 1; i < panels; i++) {
      const r = ISCO_RADIUS + i * h;
      sum += f(r) * r * (i % 2 === 0 ? 2 : 4);
    }
    return (sum * h) / 3;
  };
  return integrate(newtonian) / integrate(relativeFlux);
}

// Newtonian-limit temperature profile relative to its peak (kept here so the gain needs no import cycle).
function diskProfileNewtonian(x: number): number {
  const profile = Math.pow(x, -0.75) * Math.pow(Math.max(1 - 1 / Math.sqrt(x), 0), 0.25);
  const peakX = 49 / 36;
  const peak = Math.pow(peakX, -0.75) * Math.pow(1 - 1 / Math.sqrt(peakX), 0.25);
  return profile / peak;
}

export const RELATIVISTIC_BRIGHTNESS_GAIN = equalLuminosityGain();
