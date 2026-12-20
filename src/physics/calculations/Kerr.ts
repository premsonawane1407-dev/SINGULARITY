/**
 * Kerr spacetime (a rotating, uncharged black hole) in Boyer–Lindquist coordinates (t, r, θ, φ).
 * Units G = c = 1 and lengths in M = GM/c² (decision P-01); the spin parameter `a` is J/M in the same units.
 *
 *     Σ = r² + a² cos²θ        Δ = r² − 2r + a²        A = (r² + a²)² − a² Δ sin²θ
 *
 * Sign convention (decision P-22): the accretion disk always circulates in the +φ direction (counter-clockwise
 * seen from +Y). A **positive** spin is therefore *prograde* — the hole turns the same way as the gas — and a
 * **negative** spin means the gas orbits against the hole's rotation (a *retrograde* disk). Every formula below
 * for equatorial circular orbits is for gas moving in +φ, so a signed `a` covers both cases.
 *
 * Sources (all re-derived or checked numerically in Kerr.test.ts):
 *   Bardeen, Press & Teukolsky 1972, ApJ 178, 347 (circular orbits, ISCO, photon orbits);
 *   Bardeen 1973 (shadow curve); Carter 1968 (constants of motion); Page & Thorne 1974 (disk flux).
 */

/** Largest spin offered in the UI. Thorne (1974) showed that accretion spins a hole up only to a ≈ 0.998 M. */
export const SPIN_LIMIT = 0.998;

export function clampSpin(a: number): number {
  if (!Number.isFinite(a)) return 0;
  return Math.min(SPIN_LIMIT, Math.max(-SPIN_LIMIT, a));
}

// ── horizons and the ergosphere ───────────────────────────────────────────────────────────────────

/** Outer event horizon r₊ = 1 + √(1 − a²). */
export function outerHorizonRadius(a: number): number {
  return 1 + Math.sqrt(Math.max(0, 1 - a * a));
}

/** Inner (Cauchy) horizon r₋ = 1 − √(1 − a²). Not drawn; part of the spacetime's structure. */
export function innerHorizonRadius(a: number): number {
  return 1 - Math.sqrt(Math.max(0, 1 - a * a));
}

/** Outer boundary of the ergosphere, r_E(θ) = 1 + √(1 − a² cos²θ): inside it nothing can stand still. */
export function ergosphereRadius(a: number, theta: number): number {
  const c = Math.cos(theta);
  return 1 + Math.sqrt(Math.max(0, 1 - a * a * c * c));
}

// ── equatorial circular orbits (gas moving in +φ) ─────────────────────────────────────────────────

/** Innermost stable circular orbit for gas moving in +φ (BPT 1972, eq. 2.21): 6 → 1 as a → 1, 6 → 9 as a → −1. */
export function iscoRadius(a: number): number {
  const s = Math.abs(a);
  const z1 = 1 + Math.cbrt(1 - s * s) * (Math.cbrt(1 + s) + Math.cbrt(1 - s));
  const z2 = Math.sqrt(3 * s * s + z1 * z1);
  const root = Math.sqrt((3 - z1) * (3 + z1 + 2 * z2));
  return 3 + z2 - (a >= 0 ? root : -root);
}

/** Equatorial circular *photon* orbit that co-rotates with the disk (a > 0: prograde, small; a < 0: retrograde, large). */
export function photonOrbitRadius(a: number): number {
  return 2 * (1 + Math.cos((2 / 3) * Math.acos(-a)));
}

/** The equatorial photon orbit that counter-rotates with the disk. */
export function counterRotatingPhotonOrbitRadius(a: number): number {
  return 2 * (1 + Math.cos((2 / 3) * Math.acos(a)));
}

/** Angular velocity of a circular equatorial geodesic, Ω = dφ/dt = 1/(r^(3/2) + a), for gas moving in +φ. */
export function circularOrbitOmega(r: number, a: number): number {
  return 1 / (Math.pow(r, 1.5) + a);
}

/** Denominator D = r^(3/2) − 3 r^(1/2) + 2a shared by E, L and u^t; positive outside the photon orbit. */
function orbitDenominator(r: number, a: number): number {
  return Math.pow(r, 1.5) - 3 * Math.sqrt(r) + 2 * a;
}

/** Specific energy E = (r^(3/2) − 2 r^(1/2) + a) / (r^(3/4) √D) of a circular geodesic. */
export function circularOrbitEnergy(r: number, a: number): number {
  return (Math.pow(r, 1.5) - 2 * Math.sqrt(r) + a) / (Math.pow(r, 0.75) * Math.sqrt(orbitDenominator(r, a)));
}

/** Specific angular momentum L = (r² − 2a r^(1/2) + a²) / (r^(3/4) √D) of a circular geodesic. */
export function circularOrbitAngularMomentum(r: number, a: number): number {
  return (r * r - 2 * a * Math.sqrt(r) + a * a) / (Math.pow(r, 0.75) * Math.sqrt(orbitDenominator(r, a)));
}

/** u^t = dt/dτ of a circular geodesic = (r^(3/2) + a) / (r^(3/4) √D). */
export function circularOrbitUt(r: number, a: number): number {
  return (Math.pow(r, 1.5) + a) / (Math.pow(r, 0.75) * Math.sqrt(orbitDenominator(r, a)));
}

/** Fraction of rest-mass energy released by gas that spirals in to the ISCO: 1 − E(r_isco). 5.7 % at a = 0, 32 % at 0.998. */
export function radiativeEfficiency(a: number): number {
  return 1 - circularOrbitEnergy(iscoRadius(a), a);
}

// ── the metric pieces needed by the observer and the ray ───────────────────────────────────────────

export function sigma(r: number, mu: number, a: number): number {
  return r * r + a * a * mu * mu;
}

export function delta(r: number, a: number): number {
  return r * r - 2 * r + a * a;
}

/**
 * Locally non-rotating observer (ZAMO, Bardeen 1972) at (r, θ): lapse α, frame-dragging rate ω = −g_tφ/g_φφ and
 * the circumferential radius ϖ = √g_φφ. At the poles and far away it is the same as a static observer.
 */
export interface ZamoFrame {
  alpha: number;
  omega: number;
  varpi: number;
  sigma: number;
  delta: number;
}

export function zamoFrame(r: number, mu: number, a: number, sin2Theta?: number): ZamoFrame {
  const sg = sigma(r, mu, a);
  const dl = delta(r, a);
  const s2 = sin2Theta ?? 1 - mu * mu;
  const aa = (r * r + a * a) ** 2 - a * a * dl * s2;
  return {
    alpha: Math.sqrt((sg * dl) / aa),
    omega: (2 * a * r) / aa,
    varpi: Math.sqrt((aa * s2) / sg),
    sigma: sg,
    delta: dl,
  };
}

// ── the separated geodesic equations (Carter 1968) in Mino time ───────────────────────────────────

/**
 * Radial potential for a photon with E = 1, L_z = λ and Carter constant η = Q/E²:
 *     R(r) = (r² + a² − aλ)² − Δ [η + (λ − a)²]       (dr/dσ)² = R(r)
 */
export function radialPotential(r: number, a: number, lambda: number, eta: number): number {
  const p = r * r + a * a - a * lambda;
  return p * p - delta(r, a) * (eta + (lambda - a) * (lambda - a));
}

/** ½ dR/dr — the radial acceleration d²r/dσ² (no square roots, no sign to track at a turning point). */
export function radialAcceleration(r: number, a: number, lambda: number, eta: number): number {
  const p = r * r + a * a - a * lambda;
  return 2 * r * p - (r - 1) * (eta + (lambda - a) * (lambda - a));
}

/**
 * The same radial motion in u = 1/r, which is regular at infinity (where r̈ = ... blows up like r²):
 *     (du/dσ)² = P(u) = R(r)/r⁴ = 1 + (2c − K)u² + 2K u³ + (c² − a²K)u⁴,   c = a² − aλ,  K = η + (λ − a)².
 * For a = 0 this is the Binet equation (c = 0, K = b²). The production tracer integrates u, not r.
 */
export function inverseRadialPotential(u: number, a: number, lambda: number, eta: number): number {
  const c = a * a - a * lambda;
  const k = eta + (lambda - a) * (lambda - a);
  const u2 = u * u;
  return 1 + (2 * c - k) * u2 + 2 * k * u2 * u + (c * c - a * a * k) * u2 * u2;
}

/** ½ dP/du — the acceleration d²u/dσ², a cubic polynomial in u. */
export function inverseRadialAcceleration(u: number, a: number, lambda: number, eta: number): number {
  const c = a * a - a * lambda;
  const k = eta + (lambda - a) * (lambda - a);
  return (2 * c - k) * u + 3 * k * u * u + 2 * (c * c - a * a * k) * u * u * u;
}

/** Polar potential in μ = cos θ:  (dμ/dσ)² = Θμ(μ) = η − (η + λ² − a²) μ² − a² μ⁴ (a polynomial: no pole at θ = 0, π). */
export function polarPotential(mu: number, a: number, lambda: number, eta: number): number {
  const m2 = mu * mu;
  return eta - (eta + lambda * lambda - a * a) * m2 - a * a * m2 * m2;
}

/** ½ dΘμ/dμ — the polar acceleration d²μ/dσ². */
export function polarAcceleration(mu: number, a: number, lambda: number, eta: number): number {
  return -(eta + lambda * lambda - a * a) * mu - 2 * a * a * mu * mu * mu;
}

/**
 * dφ/dσ for a photon travelling forward in time:  λ/(1 − μ²) − a + a (r² + a² − aλ)/Δ.
 * `sin2Theta` = 1 − μ² may be passed when the caller tracks it separately: next to the spin axis μ rounds to 1 long
 * before sin²θ does (single precision: μ has a spacing of 6·10⁻⁸ there), and the term is a narrow spike in 1/sin²θ.
 */
export function azimuthRate(r: number, mu: number, a: number, lambda: number, sin2Theta?: number): number {
  const p = r * r + a * a - a * lambda;
  return lambda / (sin2Theta ?? 1 - mu * mu) - a + (a * p) / delta(r, a);
}

// ── the shadow (Bardeen 1973) ──────────────────────────────────────────────────────────────────────

/**
 * Spherical photon orbit of radius r_p: the photon's λ and η (E = 1). The set of these over the photon region
 * r_ph,pro ≤ r_p ≤ r_ph,retro is the edge of the shadow. Returns null at r = a-dependent singular points.
 *     λ = [ (r² − a²) + ... ]  written here in the equivalent form of Bardeen (1973), eqs. 2.14–2.15.
 */
export function sphericalPhotonOrbitConstants(rp: number, a: number): { lambda: number; eta: number } | null {
  if (Math.abs(a) < 1e-12) {
    // Schwarzschild: every spherical orbit is at r = 3 and every direction is equivalent; the limit is λ² + η = 27.
    return { lambda: 0, eta: 27 };
  }
  const lambda = -(rp * rp * rp - 3 * rp * rp + a * a * rp + a * a) / (a * (rp - 1));
  const eta = (rp * rp * rp * (4 * a * a - rp * (rp - 3) * (rp - 3))) / (a * a * (rp - 1) * (rp - 1));
  if (!Number.isFinite(lambda) || !Number.isFinite(eta)) return null;
  return { lambda, eta };
}
