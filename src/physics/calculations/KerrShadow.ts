/**
 * The shadow of a Kerr black hole as a curve on the observer's sky (Bardeen 1973), for an observer at finite
 * distance in a locally non-rotating frame.
 *
 * The edge of the shadow is made of photons on *spherical photon orbits* — orbits at constant radius r_p inside the
 * photon region r_ph,pro ≤ r_p ≤ r_ph,retro. Each r_p has one pair (λ, η) (Kerr.ts: sphericalPhotonOrbitConstants).
 * A photon with those constants reaches the observer from a direction fixed by the observer's local frame; the
 * set of those directions, over all r_p for which the photon can exist at the observer's latitude, is the
 * shadow's boundary. This function returns it as an angular radius ρ(ψ) around the direction to the hole, with ψ
 * measured in the picture plane from the camera's right vector towards its up vector.
 */

import { counterRotatingPhotonOrbitRadius, photonOrbitRadius, sphericalPhotonOrbitConstants, zamoFrame } from './Kerr';
import type { Vec3 } from '../geodesics/schwarzschildRay';
import { kerrObserver } from '../geodesics/kerrRay';


export interface ShadowBasis {
  /** Camera position (scene axes). */
  camPos: Vec3;
  /** Camera basis (scene axes), unit vectors: right, up, forward (towards the hole). */
  right: Vec3;
  up: Vec3;
  forward: Vec3;
}

export interface ShadowPoint {
  /** Angle from the direction to the hole's centre, radians. */
  rho: number;
  /** Angle in the picture plane, radians, from `right` towards `up`, in (−π, π]. */
  psi: number;
}

const dot3 = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;

/**
 * Points of the shadow edge, unsorted (two branches, d_θ > 0 and d_θ < 0). `samples` is the number of photon-orbit
 * radii tried. Empty for an observer too close for any photon-orbit direction to reach (never for r ≥ 3).
 */
export function kerrShadowPoints(basis: ShadowBasis, a: number, samples = 2000): ShadowPoint[] {
  const obs = kerrObserver(basis.camPos);
  const z = zamoFrame(obs.r, obs.mu, a);
  const out: ShadowPoint[] = [];
  if (Math.abs(a) < 1e-9) {
    // Schwarzschild: a circle of angular radius asin(b_c √(1 − 2/r)/r) about the line of sight
    const s = Math.min(1, ((3 * Math.sqrt(3)) / obs.r) * Math.sqrt(1 - 2 / obs.r));
    const rho = obs.r >= 3 ? Math.asin(s) : Math.PI - Math.asin(s);
    for (let i = 0; i < samples; i++) out.push({ rho, psi: (i / samples) * 2 * Math.PI - Math.PI });
    return out;
  }
  const rLo = Math.min(photonOrbitRadius(a), counterRotatingPhotonOrbitRadius(a));
  const rHi = Math.max(photonOrbitRadius(a), counterRotatingPhotonOrbitRadius(a));
  const eMu = 1 - obs.mu * obs.mu;
  for (let i = 0; i <= samples; i++) {
    const rp = rLo + ((rHi - rLo) * i) / samples;
    const c = sphericalPhotonOrbitConstants(rp, a);
    if (!c) continue;
    const { lambda, eta } = c;
    // p_θ² of the arriving photon at the observer's latitude
    const pTheta2 = eta + a * a * obs.mu * obs.mu - (lambda * lambda * obs.mu * obs.mu) / Math.max(eMu, 1e-12);
    if (pTheta2 < 0) continue;
    const eLoc = (1 - z.omega * lambda) / z.alpha;
    if (!(eLoc > 0)) continue; // this photon cannot reach a ZAMO here (moving against the frame dragging at the ergosphere)
    const dph = (-lambda / z.varpi) / eLoc;
    const pTheta = Math.sqrt(pTheta2);
    for (const sign of [1, -1]) {
      const dth = (-sign * pTheta) / (Math.sqrt(z.sigma) * eLoc);
      const dr2 = 1 - dth * dth - dph * dph;
      if (dr2 < 0) continue;
      const dr = -Math.sqrt(dr2); // looking towards the hole
      const d: Vec3 = {
        x: dr * obs.triad.r.x + dth * obs.triad.theta.x + dph * obs.triad.phi.x,
        y: dr * obs.triad.r.y + dth * obs.triad.theta.y + dph * obs.triad.phi.y,
        z: dr * obs.triad.r.z + dth * obs.triad.theta.z + dph * obs.triad.phi.z,
      };
      const f = dot3(d, basis.forward);
      const rx = dot3(d, basis.right);
      const ry = dot3(d, basis.up);
      out.push({ rho: Math.atan2(Math.hypot(rx, ry), f), psi: Math.atan2(ry, rx) });
    }
  }
  return out;
}

/**
 * ρ(ψ) on a uniform grid of `n` angles ψ_k = −π + 2πk/n (k = 0 … n−1), by interpolating the sorted points of
 * `kerrShadowPoints`. The shadow is star-shaped about the line of sight, so ρ is single valued.
 */
export function kerrShadowTable(basis: ShadowBasis, a: number, n = 64): Float64Array {
  const pts = kerrShadowPoints(basis, a, 4000).sort((p, q) => p.psi - q.psi);
  const table = new Float64Array(n);
  if (pts.length === 0) return table;
  for (let k = 0; k < n; k++) {
    const psi = -Math.PI + (2 * Math.PI * k) / n;
    // binary search for the bracketing points (wrapping around ±π)
    let lo = 0;
    let hi = pts.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (pts[mid]!.psi <= psi) lo = mid;
      else hi = mid;
    }
    let a0 = pts[lo]!;
    let a1 = pts[hi]!;
    if (psi < pts[0]!.psi) {
      a0 = { rho: pts[pts.length - 1]!.rho, psi: pts[pts.length - 1]!.psi - 2 * Math.PI };
      a1 = pts[0]!;
    } else if (psi > pts[pts.length - 1]!.psi) {
      a0 = pts[pts.length - 1]!;
      a1 = { rho: pts[0]!.rho, psi: pts[0]!.psi + 2 * Math.PI };
    }
    const span = a1.psi - a0.psi;
    const t = span > 1e-14 ? (psi - a0.psi) / span : 0;
    table[k] = a0.rho + (a1.rho - a0.rho) * Math.min(1, Math.max(0, t));
  }
  return table;
}

/** Mean of a table of angular radii (the radius of the equal-area circle is close to this). */
export function meanShadowRadius(table: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < table.length; i++) s += table[i]!;
  return s / table.length;
}
