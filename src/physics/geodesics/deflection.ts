/**
 * Independent reference for light bending in Schwarzschild spacetime (CPU, float64).
 *
 * This is deliberately a *different method* from the step-by-step integrator in
 * schwarzschildRay.ts, so the two can validate each other (validation items V-05 … V-08).
 *
 * For a photon with impact parameter b > b_c coming from infinity, the total angle swept is
 *
 *     Δφ = 2 ∫₀^{u₂} du / √(1/b² − u² + 2u³)  ,     deflection = Δφ − π ,
 *
 * where u₂ is the smaller positive root of 2u³ − u² + 1/b² = 0 (the turning point u = 1/r_min).
 * The cubic has three real roots u₁ < 0 < u₂ < u₃ when b > b_c, given in closed form by the
 * trigonometric solution (θ = arccos(1 − 54/b²)):
 *
 *     u₃ = 1/6 + (1/3) cos(θ/3),  u₂ = 1/6 + (1/3) cos(θ/3 − 2π/3),  u₁ = 1/6 + (1/3) cos(θ/3 − 4π/3).
 *
 * The integral has an integrable endpoint singularity and, near b_c, a near-singularity. The substitution
 * u = u₂ − κ² sinh²τ / … removes both:  with κ² = u₃ − u₂ and s = κ sinh τ, u = u₂ − s²,
 *
 *     Δφ = 4 ∫₀^T dτ / √( 2 (u₂ − u₁ − κ² sinh²τ) ),     T = asinh(√u₂ / κ),
 *
 * a smooth integrand, evaluated with composite Simpson (Darwin 1959 gives the elliptic-integral form).
 */

import { CRITICAL_IMPACT_PARAMETER } from '../calculations/PhotonSphere';

/** Roots of 2u³ − u² + 1/b² = 0 for b > b_c, ordered u₁ < u₂ < u₃. */
export function turningPointRoots(b: number): { u1: number; u2: number; u3: number } {
  if (!(b > CRITICAL_IMPACT_PARAMETER)) throw new RangeError(`b must exceed b_c = 3√3 M, got ${b}`);
  const theta = Math.acos(1 - 54 / (b * b));
  return {
    u3: 1 / 6 + Math.cos(theta / 3) / 3,
    u2: 1 / 6 + Math.cos(theta / 3 - (2 * Math.PI) / 3) / 3,
    u1: 1 / 6 + Math.cos(theta / 3 - (4 * Math.PI) / 3) / 3,
  };
}

/** Closest approach radius (M) of a ray with impact parameter b > b_c. */
export function closestApproach(b: number): number {
  return 1 / turningPointRoots(b).u2;
}

/**
 * Total deflection angle (radians) of a light ray from infinity to infinity with impact parameter b > b_c.
 * Uses `panels` Simpson panels (even); the default is converged to far below 1e-10 over b ∈ (b_c(1+1e-9), 1e6).
 */
export function deflectionAngle(b: number, panels = 4000): number {
  const { u1, u2, u3 } = turningPointRoots(b);
  const kappa = Math.sqrt(u3 - u2);
  const upper = Math.asinh(Math.sqrt(u2) / kappa);
  const integrand = (tau: number) => {
    const s = Math.sinh(tau);
    return 1 / Math.sqrt(2 * (u2 - u1 - kappa * kappa * s * s));
  };
  const n = panels % 2 === 0 ? panels : panels + 1;
  const h = upper / n;
  let sum = integrand(0) + integrand(upper);
  for (let i = 1; i < n; i++) sum += integrand(i * h) * (i % 2 === 0 ? 2 : 4);
  const dphi = 4 * (h / 3) * sum;
  return dphi - Math.PI;
}

/** Weak-field expansion  α ≈ 4/b + (15π/4)/b²  (M = 1); the next term is (128/3)/b³. */
export function deflectionWeakField(b: number): number {
  return 4 / b + (15 * Math.PI) / 4 / (b * b);
}

/**
 * Strong-field logarithmic law near the critical curve (Bozza et al. 2001):
 *   α ≈ −ln(b/b_c − 1) + b̄ ,   b̄ = ln[216(7 − 4√3)] − π ≈ −0.4002.
 */
export const STRONG_FIELD_CONSTANT = Math.log(216 * (7 - 4 * Math.sqrt(3))) - Math.PI;
export function deflectionStrongField(b: number): number {
  return -Math.log(b / CRITICAL_IMPACT_PARAMETER - 1) + STRONG_FIELD_CONSTANT;
}
