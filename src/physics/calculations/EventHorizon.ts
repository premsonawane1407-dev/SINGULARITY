import { gravitationalRadiusMeters } from './constants';

/**
 * Event horizon of a non-rotating (Schwarzschild) black hole.
 *
 *   r_s = 2GM/c²  →  2 in M units.
 *
 * The horizon is a property of spacetime. It is NOT what the eye sees as "the dark disc":
 * that is the apparent *shadow* (see PhotonSphere.ts), roughly 2.6× larger for a distant observer.
 */
export const EVENT_HORIZON_RADIUS = 2;

/** Schwarzschild radius r_s = 2GM/c² in metres for a mass in solar masses. */
export function eventHorizonRadiusMeters(massSolar: number): number {
  return EVENT_HORIZON_RADIUS * gravitationalRadiusMeters(massSolar);
}
