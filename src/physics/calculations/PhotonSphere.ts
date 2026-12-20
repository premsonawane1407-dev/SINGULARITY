import { EVENT_HORIZON_RADIUS } from './EventHorizon';

/**
 * Photon sphere and shadow of a Schwarzschild black hole (M units).
 *
 * Null geodesics in the equatorial plane obey  (dr/dλ)² = E² − L²·(1−2/r)/r².
 * Circular photon orbits sit at the maximum of V(r) = (1−2/r)/r², which gives
 *
 *   r_ph = 3          (photon sphere, unstable)
 *   b_c  = L/E = 3√3  (critical impact parameter ≈ 5.196)
 *
 * Rays with b < b_c are captured; b > b_c escape (or are deflected). A distant observer
 * therefore sees a dark disc of radius b_c = 3√3 M = 2.598 r_s — the *shadow*, not the horizon.
 */
export const PHOTON_SPHERE_RADIUS = 3;
export const CRITICAL_IMPACT_PARAMETER = 3 * Math.sqrt(3);

/**
 * Angular radius (radians) of the shadow seen by a *static* observer at areal radius `distance`
 * (M units), measured from the direction of the black hole's centre.
 *
 * A photon reaching the observer at angle ψ from the radial direction has impact parameter
 *   b = distance · sin ψ / √(1 − 2/distance)          (Synge 1966)
 * and the shadow edge is b = b_c:
 *
 *   sin α = (3√3 / distance) · √(1 − 2/distance).
 *
 * For distance ≥ 3 the shadow is the cone of half-angle α = asin(...) around the inward direction.
 * Inside the photon sphere (2 < distance < 3) outward-going photons with b < b_c are also captured,
 * so the shadow exceeds a hemisphere: α = π − asin(...).
 */
export function shadowAngularRadius(distance: number): number {
  if (!(distance > EVENT_HORIZON_RADIUS) || !Number.isFinite(distance)) {
    throw new RangeError(`A static observer must be outside the horizon (distance > 2 M), got ${distance}`);
  }
  const s = (CRITICAL_IMPACT_PARAMETER / distance) * Math.sqrt(1 - EVENT_HORIZON_RADIUS / distance);
  const alpha = Math.asin(Math.min(1, s));
  return distance >= PHOTON_SPHERE_RADIUS ? alpha : Math.PI - alpha;
}

/** Shadow radius as a multiple of the horizon radius for a very distant observer (= 3√3/2 ≈ 2.598). */
export const SHADOW_TO_HORIZON_RATIO = CRITICAL_IMPACT_PARAMETER / EVENT_HORIZON_RADIUS;
