/**
 * Physical constants and unit conversions.
 *
 * Internal unit system of the whole project ("M units", decision P-01):
 *   G = c = 1 and the black-hole mass M = GM/c² = 1  ⇒  one length unit is one
 *   gravitational radius r_g = GM/c², one time unit is GM/c³.
 * Schwarzschild numbers in M units: horizon 2, photon sphere 3, ISCO 6.
 *
 * SI values are only needed to *display* physical sizes for a chosen mass.
 */

/** Speed of light, m/s — exact by the SI definition. */
export const SPEED_OF_LIGHT = 299_792_458;

/** Nominal solar mass parameter GM☉, m³/s² (IAU 2015 Resolution B3). Used instead of G·M☉ to avoid G's larger uncertainty. */
export const GM_SUN = 1.3271244e20;

/** Astronomical unit, m — exact (IAU 2012 Resolution B2). */
export const ASTRONOMICAL_UNIT_M = 149_597_870_700;

/** Gravitational radius GM/c² of one solar mass, metres (≈ 1476.625 m). */
export const GRAVITATIONAL_RADIUS_SUN_M = GM_SUN / (SPEED_OF_LIGHT * SPEED_OF_LIGHT);

/** Gravitational time GM/c³ of one solar mass, seconds (≈ 4.9255 µs). */
export const GRAVITATIONAL_TIME_SUN_S = GRAVITATIONAL_RADIUS_SUN_M / SPEED_OF_LIGHT;

/** GM/c² in metres for a black hole of `massSolar` solar masses. */
export function gravitationalRadiusMeters(massSolar: number): number {
  assertPositiveFinite(massSolar, 'massSolar');
  return massSolar * GRAVITATIONAL_RADIUS_SUN_M;
}

/** GM/c³ in seconds for a black hole of `massSolar` solar masses. */
export function gravitationalTimeSeconds(massSolar: number): number {
  assertPositiveFinite(massSolar, 'massSolar');
  return massSolar * GRAVITATIONAL_TIME_SUN_S;
}

export function assertPositiveFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive finite number, got ${value}`);
  }
}
