import { AZIMUTH_SENSE, orbitalAngularVelocity } from './thinDisk';

/**
 * Orbiting hot spots: warm patches of gas, each on its own circular orbit.
 *
 * Why they exist: the disk is nearly ring-shaped, and a ring looks the same however fast it turns, so
 * the rotation was invisible. A few localised patches make the motion readable. They are a visual model
 * of turbulent hot gas, not a simulation: positions are fixed at start, the patches do not shear, and
 * there is no light-travel delay.
 *
 * What is physical: each patch moves with the Keplerian angular velocity of *its own* radius (inner
 * patches lap outer ones) in the same sense as the rest of the disk (AZIMUTH_SENSE), and it is hotter than
 * its surroundings — so the frequency shift, Doppler beaming and lensing act on it exactly as on the rest
 * of the disk, and every colour scheme shows it in its own way.
 */

export interface HotSpot {
  /** Orbit radius, M. */
  radius: number;
  /** Azimuth at time 0, radians (atan2(z, x)). */
  azimuth0: number;
  /** Width along the orbit, M (1σ). */
  arcSigma: number;
  /** Width across the orbit, M (1σ). */
  radialSigma: number;
}

/** A spot's centre is this much hotter than the local disk: T → T · (1 + boost) (brightness ∝ T⁴, so ≈ 2.9×). */
export const HOT_SPOT_TEMPERATURE_BOOST = 0.3;

const RADII = [7, 9, 11.5, 15, 19.5, 25] as const;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export const HOT_SPOTS: readonly HotSpot[] = RADII.map((radius, i) => ({
  radius,
  azimuth0: wrap(i * GOLDEN_ANGLE),
  arcSigma: 0.9 + 0.08 * radius,
  radialSigma: 0.5 + 0.04 * radius,
}));
export const HOT_SPOT_COUNT = HOT_SPOTS.length;

function wrap(a: number): number {
  return a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));
}

/**
 * Azimuth of a spot at simulation time `time`. `spin` is the visual speed-up that maps simulation seconds
 * to orbital phase (the same factor the shader applies to the whole disk).
 */
export function hotSpotAzimuth(spot: HotSpot, time: number, spin: number): number {
  return wrap(spot.azimuth0 + AZIMUTH_SENSE * orbitalAngularVelocity(spot.radius) * time * spin);
}

/** Strength of the hot-spot field at a disk point, in [0, ~1.2] (CPU twin of the shader's `hotSpotField`). */
export function hotSpotField(r: number, azimuth: number, time: number, spin: number): number {
  let sum = 0;
  for (const spot of HOT_SPOTS) {
    const dAz = wrap(azimuth - hotSpotAzimuth(spot, time, spin));
    const arc = (dAz * spot.radius) / spot.arcSigma;
    const rad = (r - spot.radius) / spot.radialSigma;
    sum += Math.exp(-0.5 * (arc * arc + rad * rad));
  }
  return sum;
}
