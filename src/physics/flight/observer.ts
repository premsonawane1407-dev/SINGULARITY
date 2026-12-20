import type { Vec3 } from '../../camera/orbitMath';

/**
 * The moving observer (Milestone 08, decision P-27).
 *
 * Until now the camera was a ZAMO — a static-looking observer dragged along with the hole — and the picture was drawn for
 * that observer. A pilot moves relative to the ZAMO at the same place with a velocity β (in units of c). Nothing about the
 * *geometry* of the rays changes: the same photon arrives, only its direction and energy are measured in a different frame,
 * related to the ZAMO's by a Lorentz boost. This file is that boost (special relativity in the local frame; exact).
 *
 * Conventions. `n` is the unit vector from the observer towards the source, i.e. the direction in which an observer looks to see it
 * (the *view* direction; the photon travels along −n). `nShip` is that direction in the pilot's frame, `nZamo` in the ZAMO's frame;
 * the pilot's axes are the ZAMO's axes boosted along β (no extra rotation), so both are written in the same scene axes.
 */

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const scale = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const norm = (a: Vec3) => Math.hypot(a.x, a.y, a.z);

/** Lorentz factor of a velocity β (|β| < 1). */
export function lorentzFactor(beta: Vec3): number {
  const b2 = dot(beta, beta);
  if (!(b2 < 1)) throw new RangeError(`speed must be below the speed of light, got |β| = ${Math.sqrt(b2)}`);
  return 1 / Math.sqrt(1 - b2);
}

/**
 * Aberration: the direction in which the ZAMO sees a source, given the direction in which the pilot (moving with β relative to
 * the ZAMO) sees it. n_∥ = (n′_∥ − β)/(1 − β n′_∥), n_⊥ = n′_⊥ / (γ (1 − β n′_∥)).
 */
export function viewDirectionInZamoFrame(nShip: Vec3, beta: Vec3): Vec3 {
  const b = norm(beta);
  if (b < 1e-14) return nShip;
  const g = lorentzFactor(beta);
  const bh = scale(beta, 1 / b);
  const npar = dot(nShip, bh);
  const perp = add(nShip, scale(bh, -npar));
  const den = 1 - b * npar;
  return add(scale(bh, (npar - b) / den), scale(perp, 1 / (g * den)));
}

/** The inverse: the direction in which the pilot sees a source that the ZAMO sees in direction `nZamo`. */
export function viewDirectionInShipFrame(nZamo: Vec3, beta: Vec3): Vec3 {
  const b = norm(beta);
  if (b < 1e-14) return nZamo;
  const g = lorentzFactor(beta);
  const bh = scale(beta, 1 / b);
  const npar = dot(nZamo, bh);
  const perp = add(nZamo, scale(bh, -npar));
  const den = 1 + b * npar;
  return add(scale(bh, (npar + b) / den), scale(perp, 1 / (g * den)));
}

/**
 * Energy (frequency) of a photon measured by the pilot divided by the one measured by the ZAMO at the same place, for a source seen
 * by the pilot in direction `nShip`: 1 / (γ (1 − β·n′)). Greater than 1 ahead (blueshift), smaller than 1 behind.
 */
export function pilotDopplerFactor(nShip: Vec3, beta: Vec3): number {
  const g = lorentzFactor(beta);
  return 1 / (g * (1 - dot(beta, nShip)));
}

/**
 * Relativistic velocity addition: a body moves with velocity `delta` as measured by the pilot, the pilot moves with β relative to the
 * ZAMO; the ZAMO measures  [β + δ/γ + γ/(1+γ) (β·δ) β] / (1 + β·δ).
 * (δ is written in the pilot's axes, which are the ZAMO's axes boosted along β.)
 */
export function composeVelocities(beta: Vec3, delta: Vec3): Vec3 {
  const g = lorentzFactor(beta);
  const bd = dot(beta, delta);
  const k = (g / (1 + g)) * bd;
  const num = add(add(beta, scale(delta, 1 / g)), scale(beta, k));
  return scale(num, 1 / (1 + bd));
}

/** Rapidity of a speed: artanh(v) — the "proper" delta-v a rocket has spent in reaching it, additive along one direction. */
export const rapidity = (speed: number): number => Math.atanh(speed);
