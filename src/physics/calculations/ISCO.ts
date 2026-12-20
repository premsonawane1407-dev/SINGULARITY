/**
 * Circular timelike orbits around a Schwarzschild black hole (M units, per unit rest mass).
 *
 *   Ω(r) = r^(-3/2)                         (angular velocity w.r.t. coordinate time)
 *   E(r) = (1 − 2/r) / √(1 − 3/r)           (specific energy)
 *   L(r) = r / √(r − 3)                     (specific angular momentum)
 *
 * Circular orbits exist for r > 3 and are stable for r ≥ 6: the innermost stable circular orbit
 * (ISCO) is where E(r) and L(r) are minimal, r_ISCO = 6 M = 3 r_s. A thin accretion disk is
 * assumed to end there; gas inside it plunges.
 */
export const ISCO_RADIUS = 6;

export function circularOrbitAngularVelocity(r: number): number {
  assertCircularOrbitExists(r);
  return Math.pow(r, -1.5);
}

/** Coordinate-time period 2π r^(3/2) (M units). */
export function circularOrbitPeriod(r: number): number {
  assertCircularOrbitExists(r);
  return 2 * Math.PI * Math.pow(r, 1.5);
}

export function circularOrbitSpecificEnergy(r: number): number {
  assertCircularOrbitExists(r);
  return (1 - 2 / r) / Math.sqrt(1 - 3 / r);
}

export function circularOrbitSpecificAngularMomentum(r: number): number {
  assertCircularOrbitExists(r);
  return r / Math.sqrt(r - 3);
}

/** Fraction of rest-mass energy radiated by matter spiralling from infinity to the ISCO: 1 − 2√2/3 ≈ 5.72 %. */
export const ISCO_RADIATIVE_EFFICIENCY = 1 - circularOrbitSpecificEnergy(ISCO_RADIUS);

function assertCircularOrbitExists(r: number): void {
  if (!(r > 3) || !Number.isFinite(r)) {
    throw new RangeError(`Circular timelike orbits require r > 3 M, got ${r}`);
  }
}
