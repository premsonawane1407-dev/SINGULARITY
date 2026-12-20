/**
 * Tidal tensor along a timelike geodesic of Kerr spacetime (decision P-24).
 *
 * Geodesic deviation: a neighbour separated by ξ (measured in the particle's own frame) accelerates relative to the
 * particle as  d²ξ_a/dτ² = −E_ab ξ_b,  E_ab = R_{a0b0}. An eigenvalue λ < 0 of E stretches along its eigenvector,
 * λ > 0 squeezes (units M⁻², G = c = 1). In vacuum E is symmetric and trace-free.
 *
 * ─ The method ──────────────────────────────────────────────────────────────────────────────────────
 * Kerr is of Petrov type D. In Carter's orthonormal frame (the frame aligned with the principal null directions of the
 * Weyl tensor, whose members are the observers with p_θ = 0 = p_(2)… of Carter 1968)
 *     e₀ = [(r² + a²)∂_t + a∂_φ]/√(ΣΔ),   e₁ = √(Δ/Σ) ∂_r,   e₂ = ∂_θ/√Σ,   e₃ = [∂_φ + a sin²θ ∂_t]/(√Σ sin θ),
 * the complex tensor 𝓠 = E + iB (B the magnetic part) is diagonal:
 *     𝓠 = Ψ₂ · diag(2, −1, −1),          Ψ₂ = −M / (r − i a cos θ)³,       M = 1.
 * An observer that moves with velocity v along the unit vector n relative to that frame sees the tensor transformed by a
 * *complex rotation* through the angle iζ about n (ζ = rapidity, cosh ζ = γ, sinh ζ = γv):
 *     𝓠′ = Λ 𝓠 Λᵀ,   Λ = cosh ζ · 1 + i sinh ζ [n]ₓ + (1 − cosh ζ) n nᵀ.
 * E′ = Re 𝓠′ is the tidal tensor of the moving observer, in the frame obtained by boosting the Carter triad; the rotation of the
 * spatial triad about the velocity does not change eigenvalues, so the eigenvalues of E′ are the physical tidal
 * strengths whatever triad the particle carries. (Marck 1983 follows the same route with a parallel-propagated frame.)
 *
 * The velocity relative to the Carter frame follows from the constants of motion (E, L) and the Mino-time velocities:
 *     p_(0) = [E(r²+a²) − aL]/√(ΣΔ),   p_(1) = ṙ/√(ΣΔ),   p_(2) = −μ̇/(sin θ √Σ),   p_(3) = (L − aE sin²θ)/(√Σ sin θ),
 * with p_(0)² = 1 + p_(1)² + p_(2)² + p_(3)² (which is the radial and polar equations of motion; the tests check it).
 *
 * Validation (tidal.test.ts): static and circular-orbit closed forms of Schwarzschild, trace = 0, the invariant
 * tr(E²) − tr(B²) = 6 Re Ψ₂², and agreement of the eigenvalues with an *independent* computation that differentiates the
 * Kerr metric numerically to get the Riemann tensor (tidalReference.ts), at many points, velocities and spins.
 */

import { outerHorizonRadius } from '../calculations/Kerr';
import type { ParticleConstants, ParticleState } from './kerrParticle';
import { particleSin2Theta } from './kerrParticle';

export type Mat3 = [[number, number, number], [number, number, number], [number, number, number]];

export interface TidalTensor {
  /** Symmetric real tidal tensor E′ in the boosted Carter triad (M⁻²). */
  electric: Mat3;
  /** Magnetic part B′ (zero for static Schwarzschild observers). */
  magnetic: Mat3;
  /** Eigenvalues of E′, ascending (M⁻²): negative = stretching, positive = squeezing. */
  eigenvalues: [number, number, number];
  /** Strongest stretching rate = −λ_min if negative, else 0 (M⁻²). */
  stretch: number;
  /** Strongest squeezing rate = λ_max if positive, else 0 (M⁻²). */
  squeeze: number;
  /** Speed relative to the Carter frame and its Lorentz factor. */
  speedCarter: number;
  gammaCarter: number;
}

const zero3 = (): Mat3 => [
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
];

/** Eigenvalues of a real symmetric 3×3 matrix (ascending), by cyclic Jacobi rotations. */
export function symmetricEigenvalues(m: Mat3): [number, number, number] {
  const a: number[][] = m.map((row) => [...row]);
  for (let sweep = 0; sweep < 30; sweep++) {
    const off = Math.abs(a[0]![1]!) + Math.abs(a[0]![2]!) + Math.abs(a[1]![2]!);
    if (off < 1e-300) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]] as const) {
      const apq = a[p]![q]!;
      if (Math.abs(apq) < 1e-300) continue;
      const theta = (a[q]![q]! - a[p]![p]!) / (2 * apq);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1);
      const s = t * c;
      for (let k = 0; k < 3; k++) {
        const akp = a[k]![p]!;
        const akq = a[k]![q]!;
        a[k]![p] = c * akp - s * akq;
        a[k]![q] = s * akp + c * akq;
      }
      for (let k = 0; k < 3; k++) {
        const apk = a[p]![k]!;
        const aqk = a[q]![k]!;
        a[p]![k] = c * apk - s * aqk;
        a[q]![k] = s * apk + c * aqk;
      }
    }
  }
  const ev = [a[0]![0]!, a[1]![1]!, a[2]![2]!].sort((x, y) => x - y);
  return [ev[0]!, ev[1]!, ev[2]!];
}

/**
 * Tidal tensor of an observer with Carter-frame momentum components (p₁, p₂, p₃) per unit mass (p₀ = √(1 + |p|²)) at (r, μ = cos θ).
 */
export function kerrTidalFromCarterMomentum(r: number, mu: number, a: number, p1: number, p2: number, p3: number): TidalTensor {
  // Ψ₂ = −1/(r − i a μ)³ = −(r + i a μ)³ / (r² + a² μ²)³
  const sigma = r * r + a * a * mu * mu;
  const re3 = r * r * r - 3 * r * (a * mu) ** 2; // Re (r + i a μ)³
  const im3 = 3 * r * r * (a * mu) - (a * mu) ** 3; // Im (r + i a μ)³
  const s3 = sigma * sigma * sigma;
  const psiRe = -re3 / s3;
  const psiIm = -im3 / s3;

  const pMag = Math.hypot(p1, p2, p3);
  const gamma = Math.sqrt(1 + pMag * pMag);
  // cosh ζ = γ, sinh ζ = |p|; n = p/|p| (any unit vector at rest)
  const n = pMag > 1e-300 ? [p1 / pMag, p2 / pMag, p3 / pMag] : [1, 0, 0];
  const ch = gamma;
  const sh = pMag;
  // Λ = ch·1 + i sh [n]× + (1 − ch) n nᵀ : real part and imaginary part
  const lamRe = zero3();
  const lamIm = zero3();
  const cross: Mat3 = [
    [0, -n[2]!, n[1]!],
    [n[2]!, 0, -n[0]!],
    [-n[1]!, n[0]!, 0],
  ];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      lamRe[i]![j] = (i === j ? ch : 0) + (1 - ch) * n[i]! * n[j]!;
      lamIm[i]![j] = sh * cross[i]![j]!;
    }
  }
  // 𝓠 = Ψ₂ · diag(2, −1, −1)
  const d = [2, -1, -1];
  const qRe = zero3();
  const qIm = zero3();
  // 𝓠′ = Λ 𝓠 Λᵀ : (Λ 𝓠)_ik = Σ_j Λ_ij 𝓠_jk, 𝓠 diagonal → Λ_ik d_k Ψ₂
  const tRe = zero3();
  const tIm = zero3();
  for (let i = 0; i < 3; i++) {
    for (let k = 0; k < 3; k++) {
      const lr = lamRe[i]![k]! * d[k]!;
      const li = lamIm[i]![k]! * d[k]!;
      tRe[i]![k] = lr * psiRe - li * psiIm;
      tIm[i]![k] = lr * psiIm + li * psiRe;
    }
  }
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      let sr = 0;
      let si = 0;
      for (let k = 0; k < 3; k++) {
        // (T Λᵀ)_ij = Σ_k T_ik Λ_jk
        sr += tRe[i]![k]! * lamRe[j]![k]! - tIm[i]![k]! * lamIm[j]![k]!;
        si += tRe[i]![k]! * lamIm[j]![k]! + tIm[i]![k]! * lamRe[j]![k]!;
      }
      qRe[i]![j] = sr;
      qIm[i]![j] = si;
    }
  }
  const ev = symmetricEigenvalues(qRe);
  return {
    electric: qRe,
    magnetic: qIm,
    eigenvalues: ev,
    stretch: Math.max(0, -ev[0]),
    squeeze: Math.max(0, ev[2]),
    speedCarter: sh / gamma,
    gammaCarter: gamma,
  };
}

/** Carter-frame momentum components (p₁, p₂, p₃) and p₀ of a massive particle in its present state. */
export function carterMomentum(s: ParticleState, c: ParticleConstants): { p0: number; p1: number; p2: number; p3: number } {
  const q = particleSin2Theta(s.mu, s.mud, c);
  const sinTheta = Math.sqrt(q);
  const sigma = s.r * s.r + c.a * c.a * s.mu * s.mu;
  const delta = s.r * s.r - 2 * s.r + c.a * c.a;
  const sd = Math.sqrt(sigma * delta);
  const bigP = c.E * (s.r * s.r + c.a * c.a) - c.a * c.L;
  return {
    p0: bigP / sd,
    p1: s.rd / sd,
    p2: -s.mud / (sinTheta * Math.sqrt(sigma)),
    p3: (c.L - c.a * c.E * q) / (Math.sqrt(sigma) * sinTheta),
  };
}

/** Tidal tensor felt by a massive test particle in state `s` with constants `c`. */
export function kerrTidal(s: ParticleState, c: ParticleConstants): TidalTensor {
  if (c.mass2 !== 1) throw new RangeError('a photon has no rest frame: the tidal tensor is defined for matter only');
  if (!(s.r > outerHorizonRadius(c.a))) throw new RangeError('tidal tensor requested inside the horizon');
  const p = carterMomentum(s, c);
  return kerrTidalFromCarterMomentum(s.r, s.mu, c.a, p.p1, p.p2, p.p3);
}

// ── physical units ───────────────────────────────────────────────────────────────────────────────

/** G M☉ / c² in metres. */
export const SOLAR_GM_OVER_C2 = 1476.625;
/** Standard gravity (m/s²) and the speed of light (m/s), for the conversions below. */
export const STANDARD_GRAVITY = 9.80665;
export const SPEED_OF_LIGHT = 299792458;
/** Solar radius in metres. */
export const SOLAR_RADIUS_M = 6.957e8;

/**
 * A tidal rate λ (in M⁻², M = GM/c² the length unit) across a length Δ metres around a hole of `massSolar` solar masses, as an
 * acceleration in units of g: a = |λ| · c² Δ / (GM/c²)² / g₀. (One unit of M⁻² is c²/(GM/c²)² in s⁻² once c is restored.)
 */
export function tidalAccelerationInG(lambda: number, massSolar: number, lengthMetres: number): number {
  const m = massSolar * SOLAR_GM_OVER_C2; // GM/c² in metres
  return (Math.abs(lambda) * SPEED_OF_LIGHT * SPEED_OF_LIGHT * lengthMetres) / (m * m) / STANDARD_GRAVITY;
}

/** Mean-density tidal radius r_t ≈ R★ (M_BH/M★)^(1/3), in units of GM_BH/c² (an order-of-magnitude estimate, not a disruption threshold). */
export function tidalRadius(massSolar: number, starMassSolar: number, starRadiusSolar: number): number {
  return (starRadiusSolar * SOLAR_RADIUS_M * Math.cbrt(massSolar / starMassSolar)) / (massSolar * SOLAR_GM_OVER_C2);
}

/** Star radius expressed in M for a hole of `massSolar` solar masses. */
export function starRadiusInM(massSolar: number, starRadiusSolar: number): number {
  return (starRadiusSolar * SOLAR_RADIUS_M) / (massSolar * SOLAR_GM_OVER_C2);
}
