/**
 * Independent reference for the Kerr ray tracer — used by the tests only, never by the application.
 *
 * It integrates Hamilton's equations for a photon, H = ½ g^μν p_μ p_ν = 0, in Boyer–Lindquist coordinates
 * (r, θ, φ, p_r, p_θ) in the affine parameter, with the *full inverse metric* and an adaptive Dormand–Prince
 * 5(4) integrator at 1e-12 tolerance. The derivatives ∂H/∂r and ∂H/∂θ are taken numerically (5-point stencil),
 * so nothing here uses Carter's constant, the separated potentials R(r) and Θ(θ), or Mino time — the three
 * ingredients of the production tracer. What the two share is the map from the observer's local frame to
 * covariant momentum components, and that is checked separately (H = 0 at the start, p_t = 1).
 *
 * Boyer–Lindquist θ has a coordinate singularity on the spin axis, so rays that pass within ~2° of it are
 * refused (the production tracer has no such limit).
 */

import { outerHorizonRadius, zamoFrame } from '../calculations/Kerr';
import { kerrObserver, sphericalTriad } from './kerrRay';
import type { Vec3 } from './schwarzschildRay';

type State = [number, number, number, number, number]; // r, θ, φ, p_r, p_θ

interface Constants {
  a: number;
  pt: number;
  pphi: number;
}

/** H = ½ g^μν p_μ p_ν for the covariant momentum (p_t, p_r, p_θ, p_φ) at (r, θ). */
function hamiltonian(r: number, theta: number, pr: number, pth: number, k: Constants): number {
  const { a, pt, pphi } = k;
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  const sg = r * r + a * a * c * c;
  const dl = r * r - 2 * r + a * a;
  const aa = (r * r + a * a) ** 2 - a * a * dl * s * s;
  const gtt = -aa / (sg * dl);
  const gtp = (-2 * a * r) / (sg * dl);
  const gpp = (dl - a * a * s * s) / (sg * dl * s * s);
  return 0.5 * ((dl / sg) * pr * pr + (1 / sg) * pth * pth + gtt * pt * pt + 2 * gtp * pt * pphi + gpp * pphi * pphi);
}

function derivative(x: State, k: Constants): State {
  const [r, th, , pr, pth] = x;
  const { a, pt, pphi } = k;
  const s = Math.sin(th);
  const c = Math.cos(th);
  const sg = r * r + a * a * c * c;
  const dl = r * r - 2 * r + a * a;
  const aa = (r * r + a * a) ** 2 - a * a * dl * s * s;
  const gtp = (-2 * a * r) / (sg * dl);
  const gpp = (dl - a * a * s * s) / (sg * dl * s * s);
  const H = (rr: number, tt: number) => hamiltonian(rr, tt, pr, pth, k);
  const hr = 1e-4 * Math.max(1, Math.abs(r - outerHorizonRadius(a)) * 0.1);
  const ht = 1e-4;
  const d5 = (f: (u: number) => number, u: number, h: number) => (-f(u + 2 * h) + 8 * f(u + h) - 8 * f(u - h) + f(u - 2 * h)) / (12 * h);
  void aa;
  return [
    (dl / sg) * pr, // dr/dς
    pth / sg, // dθ/dς
    gtp * pt + gpp * pphi, // dφ/dς
    -d5((u) => H(u, th), r, hr), // dp_r/dς
    -d5((u) => H(r, u), th, ht), // dp_θ/dς
  ];
}

// Dormand–Prince 5(4) tableau
const C = [0, 1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1];
const A: number[][] = [
  [],
  [1 / 5],
  [3 / 40, 9 / 40],
  [44 / 45, -56 / 15, 32 / 9],
  [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
  [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
];
const B5 = [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84, 0];
const B4 = [5179 / 57600, 0, 7571 / 16695, 393 / 640, -92097 / 339200, 187 / 2100, 1 / 40];
void C;

function step(x: State, h: number, k: Constants): { x5: State; err: number } {
  const ks: State[] = [];
  for (let s = 0; s < 7; s++) {
    const y = x.map((xi, i) => {
      let acc = xi;
      for (let j = 0; j < s; j++) acc += h * (A[s]![j] ?? 0) * ks[j]![i]!;
      return acc;
    }) as State;
    ks.push(derivative(y, k));
  }
  const x5 = x.map((xi, i) => xi + h * B5.reduce((acc, b, s) => acc + b * ks[s]![i]!, 0)) as State;
  let err = 0;
  for (let i = 0; i < 5; i++) {
    const e = h * B5.reduce((acc, b, s) => acc + (b - B4[s]!) * ks[s]![i]!, 0);
    err = Math.max(err, Math.abs(e) / (1e-12 + 1e-12 * Math.max(Math.abs(x[i]!), Math.abs(x5[i]!))));
  }
  return { x5, err };
}

export interface ReferenceCrossing {
  radius: number;
  /** Scene azimuth atan2(z, x) = −φ, wrapped to (−π, π]. */
  azimuth: number;
}

export interface ReferenceResult {
  status: 'captured' | 'escaped' | 'unresolved';
  exitDir?: Vec3;
  crossings: ReferenceCrossing[];
  /** |H| at the start (should be ≈ 0) and the largest |H| along the path. */
  startNullness: number;
  maxNullness: number;
  /** Carter's constant Q computed *along* the path from (θ, p_θ, p_φ, a): a conservation check. */
  carterMin: number;
  carterMax: number;
  steps: number;
}

export function traceKerrHamiltonian(camPos: Vec3, dir: Vec3, a: number, rExit = 200, maxSteps = 400000): ReferenceResult {
  const obs = kerrObserver(camPos);
  const z = zamoFrame(obs.r, obs.mu, a);
  const theta0 = Math.acos(obs.mu);
  const dr = dir.x * obs.triad.r.x + dir.y * obs.triad.r.y + dir.z * obs.triad.r.z;
  const dth = dir.x * obs.triad.theta.x + dir.y * obs.triad.theta.y + dir.z * obs.triad.theta.z;
  const dph = dir.x * obs.triad.phi.x + dir.y * obs.triad.phi.y + dir.z * obs.triad.phi.z;
  // The traced ray is the time reverse of the photon that arrives: p' = −p. Local components of p' are E_loc·d.
  const eLoc = 1 / (z.alpha - z.omega * z.varpi * dph); // normalisation only (E = 1 for the arriving photon)
  const pphi = z.varpi * eLoc * dph;
  const pt = z.alpha * eLoc - z.omega * pphi; // from p'_(t) = (p_t + ω p_φ)/α = E_loc: must come out as exactly 1
  const k: Constants = { a, pt, pphi };
  let x: State = [obs.r, theta0, obs.phi, Math.sqrt(z.sigma / z.delta) * eLoc * dr, Math.sqrt(z.sigma) * eLoc * dth];

  const carter = (s: State) => {
    const c = Math.cos(s[1]);
    const si = Math.sin(s[1]);
    // Q = p_θ² + cos²θ (−a² E² + L_z²/sin²θ), with E = −p_t of the arriving photon (p'_t = +1 here ⇒ E = −1; Q is even)
    return s[4] * s[4] + c * c * (-a * a * pt * pt + (pphi * pphi) / (si * si));
  };
  const startNullness = Math.abs(hamiltonian(x[0], x[1], x[3], x[4], k));
  let maxNullness = startNullness;
  let carterMin = carter(x);
  let carterMax = carterMin;

  const rPlus = outerHorizonRadius(a);
  const crossings: ReferenceCrossing[] = [];
  let h = 1e-3;
  let steps = 0;
  const toScene = (s: State): Vec3 => {
    const si = Math.sin(s[1]);
    const az = -s[2];
    return { x: s[0] * si * Math.cos(az), y: s[0] * Math.cos(s[1]), z: s[0] * si * Math.sin(az) };
  };

  while (steps < maxSteps) {
    const rDot = derivative(x, k)[0];
    if (x[0] > rExit && rDot > 0) {
      // local direction of the ray at this point (inverse of the initial-condition map)
      const mu = Math.cos(x[1]);
      const ze = zamoFrame(x[0], mu, a);
      const eL = (k.pt + ze.omega * k.pphi) / ze.alpha;
      const ddr = (Math.sqrt(ze.delta / ze.sigma) * x[3]) / eL;
      const ddth = x[4] / (Math.sqrt(ze.sigma) * eL);
      const ddph = k.pphi / (ze.varpi * eL);
      const n = Math.hypot(ddr, ddth, ddph);
      const tri = sphericalTriad(toScene(x));
      return {
        status: 'escaped',
        exitDir: {
          x: (ddr * tri.r.x + ddth * tri.theta.x + ddph * tri.phi.x) / n,
          y: (ddr * tri.r.y + ddth * tri.theta.y + ddph * tri.phi.y) / n,
          z: (ddr * tri.r.z + ddth * tri.theta.z + ddph * tri.phi.z) / n,
        },
        crossings,
        startNullness,
        maxNullness,
        carterMin,
        carterMax,
        steps,
      };
    }
    if (x[0] < rPlus + 0.02) {
      return { status: 'captured', crossings, startNullness, maxNullness, carterMin, carterMax, steps };
    }
    if (Math.abs(Math.cos(x[1])) > 0.9994) throw new RangeError('reference integrator: ray passes too close to the spin axis');

    // size the step to the local length scale
    h = Math.min(h, 0.2 * Math.max(x[0] - rPlus, 0.05));
    let { x5, err } = step(x, h, k);
    while (err > 1) {
      h *= Math.max(0.2, 0.9 * Math.pow(err, -0.2));
      ({ x5, err } = step(x, h, k));
    }
    // equatorial plane crossing inside the step?
    const c0 = Math.cos(x[1]);
    const c1 = Math.cos(x5[1]);
    if (c0 * c1 < 0) {
      let lo = 0;
      let hi = h;
      for (let i = 0; i < 70; i++) {
        const mid = 0.5 * (lo + hi);
        const trial = step(x, mid, k).x5;
        if (c0 * Math.cos(trial[1]) < 0) hi = mid;
        else lo = mid;
      }
      const at = step(x, 0.5 * (lo + hi), k).x5;
      const az = -at[2];
      crossings.push({ radius: at[0], azimuth: az - 2 * Math.PI * Math.floor((az + Math.PI) / (2 * Math.PI)) });
    }
    x = x5;
    steps += 1;
    maxNullness = Math.max(maxNullness, Math.abs(hamiltonian(x[0], x[1], x[3], x[4], k)));
    const q = carter(x);
    carterMin = Math.min(carterMin, q);
    carterMax = Math.max(carterMax, q);
    h *= Math.min(5, Math.max(0.2, 0.9 * Math.pow(Math.max(err, 1e-10), -0.2)));
  }
  return { status: 'unresolved', crossings, startNullness, maxNullness, carterMin, carterMax, steps };
}
