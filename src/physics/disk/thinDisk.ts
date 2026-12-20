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

import { gravitationalTimeSeconds } from '../calculations/constants';

/**
 * Sense of rotation in terms of the disk azimuth φ = atan2(z, x). The disk turns about +Y (right-handed),
 * which carries +X toward −Z, so a gas parcel's azimuth DEcreases with time. This is the direction that
 * `diskGFactor` assumes (λ = L_y/E > 0 along the flow): with it the gas moving toward the observer is
 * blueshifted. Everything that moves with the disk (texture, hot spots) must use it.
 */
export const AZIMUTH_SENSE = -1;

/**
 * Angular velocity dφ/dt of a circular equatorial orbit, radians per unit M, for a hole of spin a (a = 0 by default).
 * The gas always moves in the +φ sense; a > 0 means the hole turns the same way (prograde disk), a < 0 the opposite
 * way (retrograde disk):  Ω = 1 / (r^(3/2) + a).
 */
export function orbitalAngularVelocity(r: number, a = 0): number {
  return 1 / (Math.pow(r, 1.5) + a);
}

/** Orbital period of a circular orbit at radius r (in M) for a hole of the given mass and spin, seconds of coordinate time: T = 2π (r^(3/2) + a) GM/c³. */
export function orbitalPeriodSeconds(r: number, massSolar: number, a = 0): number {
  return (2 * Math.PI * (Math.pow(r, 1.5) + a)) * gravitationalTimeSeconds(massSolar);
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
