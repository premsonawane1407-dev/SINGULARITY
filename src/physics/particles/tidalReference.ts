/**
 * Independent reference for the tidal tensor — used by the tests only, never by the application.
 *
 * It does not use Petrov type D, Ψ₂, the Carter frame or any boost formula. It takes the Kerr metric in
 * Boyer–Lindquist coordinates, differentiates it numerically (5-point stencils, first and second derivatives) to get the
 * Christoffel symbols and the Riemann tensor
 *     R_{αβγδ} = ½(g_{αδ,βγ} + g_{βγ,αδ} − g_{αγ,βδ} − g_{βδ,αγ}) + g_{μν}(Γ^μ_{βγ}Γ^ν_{αδ} − Γ^μ_{βδ}Γ^ν_{αγ})
 * (Misner–Thorne–Wheeler conventions), builds an orthonormal spatial frame orthogonal to the four-velocity by Gram–Schmidt in
 * the full metric, and forms K_ac = R_{aβcδ} u^β u^δ, whose eigenvalues are the tidal rates (d²ξ_a/dτ² = −K_ac ξ_c).
 * The four-velocity itself comes from the covariant momentum through the numerically inverted metric,
 * u^μ = g^{μν} p_ν with p = (−E, p_r, p_θ, L).
 */

import { symmetricEigenvalues, type Mat3 } from './tidal';

type M4 = number[][];
const idx = [0, 1, 2, 3];

export function kerrMetric(r: number, th: number, a: number): M4 {
  const s2 = Math.sin(th) ** 2;
  const sg = r * r + a * a * Math.cos(th) ** 2;
  const dl = r * r - 2 * r + a * a;
  const g: M4 = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
  g[0]![0] = -(1 - (2 * r) / sg);
  g[0]![3] = g[3]![0] = (-2 * a * r * s2) / sg;
  g[1]![1] = sg / dl;
  g[2]![2] = sg;
  g[3]![3] = (r * r + a * a + (2 * a * a * r * s2) / sg) * s2;
  return g;
}

export function invert4(m: M4): M4 {
  const n = 4;
  const a = m.map((row, i) => [...row, ...idx.map((j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[p]![c]!)) p = r;
    [a[c], a[p]] = [a[p]!, a[c]!];
    const d = a[c]![c]!;
    for (let j = 0; j < 2 * n; j++) a[c]![j]! /= d;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = a[r]![c]!;
      for (let j = 0; j < 2 * n; j++) a[r]![j]! -= f * a[c]![j]!;
    }
  }
  return a.map((row) => row.slice(n));
}

/** ∂g/∂x^k (k = 1 for r, 2 for θ; 0 and 3 give zero) and ∂²g/∂x^k∂x^l for the stationary, axisymmetric metric. */
function derivatives(r: number, th: number, a: number) {
  const hr = 1e-3 * Math.max(1, r);
  const ht = 2e-3;
  const G = (dr: number, dt: number) => kerrMetric(r + dr, th + dt, a);
  const d1 = (k: number): M4 => {
    const out: M4 = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
    if (k !== 1 && k !== 2) return out;
    const h = k === 1 ? hr : ht;
    const at = (x: number) => (k === 1 ? G(x, 0) : G(0, x));
    const f2 = at(2 * h);
    const f1 = at(h);
    const m1 = at(-h);
    const m2 = at(-2 * h);
    for (const i of idx) for (const j of idx) out[i]![j] = (-f2[i]![j]! + 8 * f1[i]![j]! - 8 * m1[i]![j]! + m2[i]![j]!) / (12 * h);
    return out;
  };
  const d2 = (k: number, l: number): M4 => {
    const out: M4 = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
    if ((k !== 1 && k !== 2) || (l !== 1 && l !== 2)) return out;
    if (k === l) {
      const h = k === 1 ? hr : ht;
      const at = (x: number) => (k === 1 ? G(x, 0) : G(0, x));
      const f2 = at(2 * h);
      const f1 = at(h);
      const f0 = at(0);
      const m1 = at(-h);
      const m2 = at(-2 * h);
      for (const i of idx) for (const j of idx) out[i]![j] = (-f2[i]![j]! + 16 * f1[i]![j]! - 30 * f0[i]![j]! + 16 * m1[i]![j]! - m2[i]![j]!) / (12 * h * h);
      return out;
    }
    const pp = G(hr, ht);
    const pm = G(hr, -ht);
    const mp = G(-hr, ht);
    const mm = G(-hr, -ht);
    for (const i of idx) for (const j of idx) out[i]![j] = (pp[i]![j]! - pm[i]![j]! - mp[i]![j]! + mm[i]![j]!) / (4 * hr * ht);
    return out;
  };
  return { d1: [0, 1, 2, 3].map(d1), d2: [0, 1, 2, 3].map((k) => [0, 1, 2, 3].map((l) => d2(k, l))) };
}

/** R_{αβγδ} at (r, θ) for Kerr with spin a (M = 1). */
export function riemannLowered(r: number, th: number, a: number): number[][][][] {
  const g = kerrMetric(r, th, a);
  const gi = invert4(g);
  const { d1, d2 } = derivatives(r, th, a);
  // Γ^μ_{νρ} = ½ g^{μσ}(g_{σρ,ν} + g_{σν,ρ} − g_{νρ,σ})
  const gam: number[][][] = idx.map(() => idx.map(() => [0, 0, 0, 0]));
  for (const m of idx) {
    for (const n of idx) {
      for (const p of idx) {
        let sum = 0;
        for (const s of idx) sum += 0.5 * gi[m]![s]! * (d1[n]![s]![p]! + d1[p]![s]![n]! - d1[s]![n]![p]!);
        gam[m]![n]![p] = sum;
      }
    }
  }
  const R: number[][][][] = idx.map(() => idx.map(() => idx.map(() => [0, 0, 0, 0])));
  for (const al of idx) {
    for (const be of idx) {
      for (const ga of idx) {
        for (const de of idx) {
          let v = 0.5 * (d2[be]![ga]![al]![de]! + d2[al]![de]![be]![ga]! - d2[be]![de]![al]![ga]! - d2[al]![ga]![be]![de]!);
          for (const m of idx) {
            for (const n of idx) v += g[m]![n]! * (gam[m]![be]![ga]! * gam[n]![al]![de]! - gam[m]![be]![de]! * gam[n]![al]![ga]!);
          }
          R[al]![be]![ga]![de] = v;
        }
      }
    }
  }
  return R;
}

export interface ReferenceTidal {
  eigenvalues: [number, number, number];
  /** g(u, u): should be −1. */
  normSquared: number;
  /** Trace of K: zero in vacuum. */
  trace: number;
}

/** Tidal eigenvalues for a particle with energy E, axial angular momentum L and covariant p_r, p_θ at (r, θ). */
export function referenceTidal(a: number, E: number, L: number, r: number, th: number, pr: number, pth: number): ReferenceTidal {
  const g = kerrMetric(r, th, a);
  const gi = invert4(g);
  const p = [-E, pr, pth, L];
  const u = idx.map((m) => idx.reduce((acc, n) => acc + gi[m]![n]! * p[n]!, 0));
  const dot = (x: number[], y: number[]) => idx.reduce((acc, m) => acc + idx.reduce((acc2, n) => acc2 + g[m]![n]! * x[m]! * y[n]!, 0), 0);
  const normSquared = dot(u, u);
  // spatial frame: project ∂_r, ∂_θ, ∂_φ orthogonal to u and orthonormalise (Gram–Schmidt in the full metric)
  const frame: number[][] = [];
  for (const k of [1, 2, 3]) {
    let v = [0, 0, 0, 0];
    v[k] = 1;
    const vu = dot(v, u);
    v = v.map((x, m) => x + vu * u[m]!); // g(u,u) = −1  ⇒  v + g(v,u) u ⟂ u
    for (const e of frame) {
      const c = dot(v, e);
      v = v.map((x, m) => x - c * e[m]!);
    }
    const n = Math.sqrt(dot(v, v));
    frame.push(v.map((x) => x / n));
  }
  const R = riemannLowered(r, th, a);
  const K: Mat3 = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      let sum = 0;
      for (const al of idx) for (const be of idx) for (const ga of idx) for (const de of idx) sum += R[al]![be]![ga]![de]! * frame[i]![al]! * u[be]! * frame[j]![ga]! * u[de]!;
      K[i]![j] = sum;
    }
  }
  const sym: Mat3 = [
    [K[0]![0]!, 0.5 * (K[0]![1]! + K[1]![0]!), 0.5 * (K[0]![2]! + K[2]![0]!)],
    [0.5 * (K[0]![1]! + K[1]![0]!), K[1]![1]!, 0.5 * (K[1]![2]! + K[2]![1]!)],
    [0.5 * (K[0]![2]! + K[2]![0]!), 0.5 * (K[1]![2]! + K[2]![1]!), K[2]![2]!],
  ];
  return { eigenvalues: symmetricEigenvalues(sym), normSquared, trace: K[0]![0]! + K[1]![1]! + K[2]![2]! };
}
