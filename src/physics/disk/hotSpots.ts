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

/** Distances of the spots from the inner edge of the disk, M (for a non-rotating hole: 7 … 25 M with the ISCO at 6 M). */
const OFFSETS_FROM_ISCO = [1, 3, 5.5, 9, 13.5, 19] as const;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/**
 * The spots of a disk whose inner edge (ISCO) is at `isco`. They keep their distances from the inner edge, so a
 * prograde spin (small ISCO) puts them in the bright inner disk and a retrograde spin (ISCO up to 9 M) never hides
 * them inside the inner edge.
 */
export function hotSpotsFor(isco: number): readonly HotSpot[] {
  return OFFSETS_FROM_ISCO.map((offset, i) => {
    const radius = isco + offset;
    return { radius, azimuth0: wrap(i * GOLDEN_ANGLE), arcSigma: 0.9 + 0.08 * radius, radialSigma: 0.5 + 0.04 * radius };
  });
}

/** The spots of a non-rotating hole (ISCO 6 M). */
export const HOT_SPOTS: readonly HotSpot[] = hotSpotsFor(6);
export const HOT_SPOT_COUNT = HOT_SPOTS.length;

function wrap(a: number): number {
  return a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));
}

/**
 * Azimuth of a spot at simulation time `time`. `spin` is the visual speed-up that maps simulation seconds
 * to orbital phase (the same factor the shader applies to the whole disk); `holeSpin` is the black hole's
 * dimensionless spin a/M, which sets the orbital angular velocity 1/(r^(3/2) + a).
 */
export function hotSpotAzimuth(spot: HotSpot, time: number, spin: number, holeSpin = 0): number {
  return wrap(spot.azimuth0 + AZIMUTH_SENSE * orbitalAngularVelocity(spot.radius, holeSpin) * time * spin);
}

/** Strength of the hot-spot field at a disk point, in [0, ~1.2] (CPU twin of the shader's `hotSpotField`). */
export function hotSpotField(r: number, azimuth: number, time: number, spin: number, holeSpin = 0, spots: readonly HotSpot[] = HOT_SPOTS): number {
  let sum = 0;
  for (const spot of spots) {
    const dAz = wrap(azimuth - hotSpotAzimuth(spot, time, spin, holeSpin));
    const arc = (dAz * spot.radius) / spot.arcSigma;
    const rad = (r - spot.radius) / spot.radialSigma;
    sum += Math.exp(-0.5 * (arc * arc + rad * rad));
  }
  return sum;
}
