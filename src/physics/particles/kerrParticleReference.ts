/**
 * Independent reference for the Kerr particle engine — used by the tests only, never by the application.
 *
 * It integrates Hamilton's equations for a particle with H = ½ g^μν p_μ p_ν = −½ m² in Boyer–Lindquist coordinates
 * (r, θ, φ, t, p_r, p_θ) in the proper time (affine parameter for light), with the *full inverse metric* and an adaptive
 * Dormand–Prince 5(4) integrator at 1e-12 tolerance. ∂H/∂r and ∂H/∂θ are taken numerically (5-point stencil), so
 * nothing here uses Carter's constant, the separated potentials, Mino time or the second-order equations — the
 * ingredients of the production engine. What both share is the map from the launch frame to covariant momentum
 * components; it is checked separately (H = −½ m² at the start).
 *
 * The coordinate θ has a singularity on the spin axis: orbits that pass within ~2° of it are refused.
 */

import { outerHorizonRadius } from '../calculations/Kerr';

type State = [number, number, number, number, number, number]; // r, θ, φ, t, p_r, p_θ

export interface ReferenceStart {
  a: number;
  /** m²: 1 for matter, 0 for light. */
  mass2: 0 | 1;
  /** E = −p_t and L = p_φ. */
  E: number;
  L: number;
  r: number;
  theta: number;
  phi: number;
  /** Covariant momentum components p_r, p_θ. */
  pr: number;
  pth: number;
}

function inverseMetric(r: number, th: number, a: number) {
  const s = Math.sin(th);
  const c = Math.cos(th);
  const sg = r * r + a * a * c * c;
  const dl = r * r - 2 * r + a * a;
  const aa = (r * r + a * a) ** 2 - a * a * dl * s * s;
  return {
    sg,
    dl,
    gtt: -aa / (sg * dl),
    gtp: (-2 * a * r) / (sg * dl),
    gpp: (dl - a * a * s * s) / (sg * dl * s * s),
  };
}

/** H = ½ g^μν p_μ p_ν at (r, θ) for the given covariant momentum. */
export function particleHamiltonian(r: number, th: number, pr: number, pth: number, a: number, E: number, L: number): number {
  const g = inverseMetric(r, th, a);
  return 0.5 * ((g.dl / g.sg) * pr * pr + (1 / g.sg) * pth * pth + g.gtt * E * E - 2 * g.gtp * E * L + g.gpp * L * L);
}

function derivative(x: State, k: ReferenceStart): State {
  const [r, th, , , pr, pth] = x;
  const { a, E, L } = k;
  const g = inverseMetric(r, th, a);
  const H = (rr: number, tt: number) => particleHamiltonian(rr, tt, pr, pth, a, E, L);
  const hr = 1e-4 * Math.max(1, Math.abs(r - outerHorizonRadius(a)) * 0.1);
  const ht = 1e-4;
  const d5 = (f: (u: number) => number, u: number, h: number) => (-f(u + 2 * h) + 8 * f(u + h) - 8 * f(u - h) + f(u - 2 * h)) / (12 * h);
  return [
    (g.dl / g.sg) * pr, // dr/dλ
    pth / g.sg, // dθ/dλ
    g.gtp * -E + g.gpp * L, // dφ/dλ  (p_t = −E)
    g.gtt * -E + g.gtp * L, // dt/dλ
    -d5((u) => H(u, th), r, hr),
    -d5((u) => H(r, u), th, ht),
  ];
}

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

function step(x: State, h: number, k: ReferenceStart): { x5: State; err: number } {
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
  for (const i of [0, 1, 2, 4, 5]) {
    const e = h * B5.reduce((acc, b, s) => acc + (b - B4[s]!) * ks[s]![i]!, 0);
    err = Math.max(err, Math.abs(e) / (1e-12 + 1e-12 * Math.max(Math.abs(x[i]!), Math.abs(x5[i]!))));
  }
  return { x5, err };
}

export interface ReferencePoint {
  t: number;
  r: number;
  theta: number;
  phi: number;
  /** Proper time elapsed (matter) — the integration parameter. */
  lambda: number;
  /** |H + m²/2|: how far the state is from the mass shell. */
  shellError: number;
}

/** Integrate from `start` and return the state at each requested coordinate time (ascending). Stops early if the particle is captured. */
export function integrateKerrGeodesicHamiltonian(start: ReferenceStart, times: number[]): { points: ReferencePoint[]; captured: boolean } {
  const rPlus = outerHorizonRadius(start.a);
  let x: State = [start.r, start.theta, start.phi, 0, start.pr, start.pth];
  let lambda = 0;
  let h = 1e-3;
  const points: ReferencePoint[] = [];
  const shell = (s: State) => Math.abs(particleHamiltonian(s[0], s[1], s[4], s[5], start.a, start.E, start.L) + 0.5 * start.mass2);
  let target = 0;
  for (let n = 0; n < 2_000_000 && target < times.length; n++) {
    if (x[0] < rPlus + 0.02) return { points, captured: true };
    if (Math.abs(Math.cos(x[1])) > 0.9994) throw new RangeError('reference integrator: orbit passes too close to the spin axis');
    h = Math.min(h, 0.1 * Math.max(x[0] - rPlus, 0.05), 0.5);
    let { x5, err } = step(x, h, start);
    while (err > 1) {
      h *= Math.max(0.2, 0.9 * Math.pow(err, -0.2));
      ({ x5, err } = step(x, h, start));
    }
    // landed on a requested time inside this step? bisect on the step size
    while (target < times.length && x5[3] >= times[target]!) {
      let lo = 0;
      let hi = h;
      for (let i = 0; i < 60; i++) {
        const mid = 0.5 * (lo + hi);
        if (step(x, mid, start).x5[3] >= times[target]!) hi = mid;
        else lo = mid;
      }
      const at = step(x, hi, start).x5;
      points.push({ t: at[3], r: at[0], theta: at[1], phi: at[2], lambda: lambda + hi, shellError: shell(at) });
      target += 1;
    }
    x = x5;
    lambda += h;
    h *= Math.min(5, Math.max(0.2, 0.9 * Math.pow(Math.max(err, 1e-10), -0.2)));
  }
  return { points, captured: false };
}
