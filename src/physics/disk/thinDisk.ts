/**
 * Thin accretion-disk model around a Schwarzschild black hole (M units).
 *
 * What is physics and what is a model choice:
 *  • Circular-orbit angular velocity Ω = r^(−3/2) and the ISCO inner edge r = 6 are exact Schwarzschild results.
 *  • The temperature profile T ∝ [x^(−3) (1 − x^(−1/2))]^(1/4), x = r/r_in, is the Newtonian-limit
 *    Shakura–Sunyaev / Page–Thorne form with a zero-torque inner edge. It omits the relativistic
 *    correction factors of Novikov–Thorne (planned for Milestone 05) and is labelled as such in the UI.
 *  • The frequency-shift factor g is exact for emitters on circular orbits (see `diskGFactor`).
 *  • Turbulent texture and the emerald colour ramp are visual/artistic and are NOT physics.
 */

export const ISCO_RADIUS_M = 6;

/** Unnormalised profile f(x) = x^(−3/4) (1 − x^(−1/2))^(1/4), x = r / r_in ≥ 1. Proportional to T. */
export function diskProfile(x: number): number {
  if (x <= 1) return 0;
  return Math.pow(x, -0.75) * Math.pow(1 - 1 / Math.sqrt(x), 0.25);
}

/** The profile peaks at x = (7/6)² = 49/36 (set d/dx[x⁻³ − x^(−7/2)] = 0). */
export const DISK_PROFILE_PEAK_X = 49 / 36;
export const DISK_PROFILE_PEAK = diskProfile(DISK_PROFILE_PEAK_X);

/** Temperature relative to its maximum, in [0, 1]. */
export function diskTemperatureNormalized(r: number, rInner = ISCO_RADIUS_M): number {
  return diskProfile(r / rInner) / DISK_PROFILE_PEAK;
}

/** Keplerian angular velocity of a circular orbit, radians per unit M. */
export function orbitalAngularVelocity(r: number): number {
  return Math.pow(r, -1.5);
}

/**
 * Frequency ratio g = ν_observed / ν_emitted for an emitter on a circular equatorial orbit (radius r > 3,
 * rotating about +Y) seen by a static observer at radius d, for a photon with angular momentum λ = L_y/E
 * at the emitter (positive when the photon moves along the disk's sense of rotation):
 *
 *     g = √(1 − 3/r) / [ (1 − Ω λ) √(1 − 2/d) ].
 *
 * Derivation: E_emit = u^t (E − Ω L), u^t = 1/√(1 − 3/r); E_obs = E/√(1 − 2/d).
 */
export function diskGFactor(r: number, lambda: number, observerRadius: number): number {
  const omega = orbitalAngularVelocity(r);
  return Math.sqrt(1 - 3 / r) / ((1 - omega * lambda) * Math.sqrt(1 - 2 / observerRadius));
}
