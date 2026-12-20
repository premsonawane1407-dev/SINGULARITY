/**
 * Null geodesics in Kerr spacetime — the CPU (float64) twin of the GPU ray tracer (decision P-22).
 *
 * Units G = c = 1, lengths in M. The hole sits at the origin and its spin axis is +Y of the scene. Scene
 * coordinates map to Boyer–Lindquist (r, θ, φ) as  cos θ = y / r  and  φ = −atan2(z, x): a positive φ is a
 * counter-clockwise turn seen from +Y, which is the direction the accretion disk circulates (see Kerr.ts).
 *
 * ─ Why this method ──────────────────────────────────────────────────────────────────────────────────
 * Kerr geodesics are not planar, so the Binet equation used for Schwarzschild no longer works. Carter (1968)
 * separated them: with E = 1, L_z = λ and the Carter constant η, and a "Mino time" σ with dσ = dτ_aff / Σ,
 *
 *     (dr/dσ)² = R(r)           (dμ/dσ)² = Θμ(μ),  μ = cos θ           dφ/dσ = λ/(1 − μ²) − a + a(r² + a² − aλ)/Δ
 *
 * R is a quartic and Θμ a quartic in μ: no square roots to track at turning points if the *second*-order forms
 * ü = P′/2, μ̈ = Θμ′/2 are integrated (they conserve u̇² − P and μ̇² − Θμ). Using μ instead of θ removes the pole
 * singularity, and u = 1/r instead of r removes the blow-up at infinity (ṙ = r² reaches infinity in finite Mino
 * time, which RK4 resolves poorly; P(u) = R/r⁴ is a plain quartic and u = 0 is an ordinary point). At a = 0 the
 * u equation is exactly the Binet equation of the Schwarzschild tracer. φ does not feed back into u and μ; it is
 * integrated alongside with the same RK4 stages.
 *
 * ─ The ray ───────────────────────────────────────────────────────────────────────────────────────────
 * Each view ray is a direction in the local frame of a locally non-rotating observer (ZAMO) at the camera. The
 * ray is traced *backwards* from the camera, so the photon that really arrives travels the opposite way: its
 * constants are λ = −ϖ d_φ/(α − ω ϖ d_φ), η = p_θ² + μ²(λ²/(1−μ²) − a²), and the traced path starts with the
 * reversed velocities. (At a = 0 this reproduces the Schwarzschild tracer, which is tested.)
 *
 * The same algorithm — constants, step rule, termination, plane-crossing interpolation — is written in GLSL in
 * src/rendering/shaders/blackhole.frag.glsl. Keep them in sync.
 */

import { azimuthRate, inverseRadialAcceleration, outerHorizonRadius, polarAcceleration, zamoFrame } from '../calculations/Kerr';
import type { DiskCrossing, RayStatus, Vec3 } from './schwarzschildRay';

/** Numerical settings shared with the shader (injected there as #defines). */
export const KERR_RAY_SETTINGS = {
  /**
   * Largest swept angle per step, radians (the same 0.05 as the Schwarzschild tracer; Mino step = angle / √(η + λ²)).
   * The azimuth φ has two further limits near the spin axis, where dφ/dσ = λ/sin²θ is a narrow spike: `azimuthStep`
   * and `poleApproach` below.
   */
  angleStep: 0.05,
  /** A step may not change the distance from the horizon, r − r₊, by more than this fraction. */
  radialFraction: 0.25,
  /**
   * A ray that is heading for the spin axis may not shrink sin²θ by more than this fraction in one step. Next to the
   * axis dφ/dσ = λ/sin²θ is a Lorentzian spike of width ~ λ/(η + a²) in σ: a step sized only by the *local* rate
   * (angleStep · sin²θ / |λ|) can reach it from far away and jump straight over it, which returns a random azimuth for
   * every ray in the plane of the spin axis and the camera (a vertical seam through the picture). Approaching it
   * geometrically (at most this fraction per step) lets the azimuth step see the spike coming.
   */
  poleApproach: 0.8,
  /**
   * Largest change of φ per step caused by the λ/sin²θ term, radians (that term alone; see poleApproach). The spike
   * has a width of about 1/φ̇max, so 0.1 rad per step is 6 % of it. The error of the first disk crossing's azimuth
   * grows in proportion to this number: 0.7° at 0.05, 1.4° at 0.1, 3.2° at 0.2 (worst case over rays that pass within
   * 10⁻³ of the axis; 0.17 M at r = 14 M), while the steps these rays need fall from 115 to 85.
   */
  azimuthStep: 0.1,
  /** Outward rays beyond this radius are taken as escaped (r = 200 M, as in the Schwarzschild tracer). */
  rExit: 200,
  /** Rays that fall within r₊ + this are captured. Smaller than the gap between the horizon and the ISCO (≥ 0.17 M). */
  horizonMargin: 0.02,
  /** Floor of the distance scale used by the radial step rule. */
  radialFloor: 0.01,
  /**
   * Rays that sweep more than this angle on the sky sphere (Σ h √(η + λ²), radians) come near the photon region and are
   * sampled several times per pixel. 4.3 flags escaping rays with b ≲ 1.15 b_c and captured ones with b ≳ 0.96 b_c
   * (measured at a = 0), about 3 % of a default frame.
   */
  windingSupersample: 4.3,
  /**
   * Floors that keep divisions finite (shared with the shader so both behave the same at the extremes).
   * `floorOneMinusMu2` floors sin²θ, which `traceKerrRay` computes from (μ, μ̇) without cancellation (see there) and
   * so keeps its relative precision down to the smallest value a ray can reach. `floorLambda` is the smallest |λ| a ray may have:
   * a ray in the plane of the spin axis and the camera has λ = 0 exactly, and with λ = 0 the azimuth would not
   * jump by π as the ray passes over the axis (0/0); a tiny λ makes it jump, the way every neighbouring ray does.
   */
  floorOneMinusMu2: 1e-16,
  floorLambda: 1e-6,
  floorSpeed: 1e-9,
} as const;

export interface KerrRayInput {
  /** Observer position in scene coordinates (M units); must lie outside the horizon. */
  camPos: Vec3;
  /** Unit direction of the view ray in the observer's local frame (scene axes). */
  dir: Vec3;
  /** Spin a/M, −0.998 … 0.998. Positive = the disk turns the same way as the hole. */
  spin: number;
  diskInner: number;
  diskOuter: number;
  maxSteps: number;
  /** Test hooks: override the numerical settings. */
  angleStep?: number;
  radialFraction?: number;
  poleApproach?: number;
  azimuthStep?: number;
  rExit?: number;
  /**
   * Test hook: called with the scene position of the ray at its start and after every step (the path the integrator walks,
   * which the browser tests compare with what the GPU draws). Does not change the trace.
   */
  onStep?: (position: Vec3) => void;
}

export interface KerrRayResult {
  status: RayStatus;
  exitDir?: Vec3;
  deflection?: number;
  crossings: DiskCrossing[];
  steps: number;
  /** √(η + λ²): the Schwarzschild impact parameter b when a = 0. */
  impactParameter: number;
  lambda: number;
  eta: number;
  /** Total angle swept on the sphere, Σ h √(η + λ²) — large for rays that wind around the photon region. */
  winding: number;
  /** Mino-time length of the path (diagnostics). */
  sigma: number;
  /** State when the trace stopped (diagnostics: conservation checks). rDot = dr/dσ. */
  final: { r: number; rDot: number; mu: number; muDot: number; phi: number };
}

const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const dot3 = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross3 = (a: Vec3, b: Vec3) => v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const len3 = (a: Vec3) => Math.sqrt(dot3(a, a));

/** The (r̂, θ̂, φ̂) triad at a scene point, in scene axes. Right-handed: r̂ × θ̂ = φ̂. */
export function sphericalTriad(p: Vec3): { r: Vec3; theta: Vec3; phi: Vec3 } {
  const d = len3(p);
  const rho = Math.hypot(p.x, p.z);
  // φ̂ = (z, 0, −x)/ρ; on the axis any horizontal direction will do
  const phi = rho > 1e-12 ? v(p.z / rho, 0, -p.x / rho) : v(0, 0, -1);
  const r = v(p.x / d, p.y / d, p.z / d);
  return { r, theta: cross3(phi, r), phi };
}

export interface KerrObserver {
  r: number;
  mu: number;
  /** sin θ, from the horizontal distance (accurate near the poles, where 1 − μ² is not). */
  sinTheta: number;
  /** Boyer–Lindquist φ of the camera. */
  phi: number;
  /** Local frame (scene axes). */
  triad: { r: Vec3; theta: Vec3; phi: Vec3 };
}

export function kerrObserver(camPos: Vec3): KerrObserver {
  const r = len3(camPos);
  return { r, mu: camPos.y / r, sinTheta: Math.max(Math.hypot(camPos.x, camPos.z) / r, 1e-6), phi: -Math.atan2(camPos.z, camPos.x), triad: sphericalTriad(camPos) };
}

export interface KerrInitialState {
  r: number;
  rDot: number;
  mu: number;
  muDot: number;
  phi: number;
  lambda: number;
  eta: number;
}

/** Constants of motion and the starting velocities of the backward-traced ray for a view direction `dir` at the observer. */
export function kerrInitialState(obs: KerrObserver, dir: Vec3, a: number): KerrInitialState {
  const { r, mu } = obs;
  const dr = dot3(dir, obs.triad.r);
  const dth = dot3(dir, obs.triad.theta);
  const dph = dot3(dir, obs.triad.phi);
  const sinTheta = obs.sinTheta;
  const s2 = sinTheta * sinTheta;
  const z = zamoFrame(r, mu, a, s2);
  const sqrtSigma = Math.sqrt(z.sigma);
  const eLoc = 1 / (z.alpha - z.omega * z.varpi * dph); // local photon energy per unit conserved E
  const lambdaRaw = -z.varpi * dph * eLoc;
  const lambda = Math.abs(lambdaRaw) < KERR_RAY_SETTINGS.floorLambda ? (lambdaRaw < 0 ? -1 : 1) * KERR_RAY_SETTINGS.floorLambda : lambdaRaw;
  const pTheta = -sqrtSigma * eLoc * dth; // covariant p_θ of the photon that arrives
  const eta = pTheta * pTheta + mu * mu * (lambda * lambda / s2 - a * a);
  return {
    r,
    rDot: Math.sqrt(z.delta * z.sigma) * eLoc * dr,
    mu,
    muDot: -sinTheta * sqrtSigma * eLoc * dth,
    phi: obs.phi,
    lambda,
    eta,
  };
}

/** Local direction (scene axes) of the backward ray at a point of its path — the inverse of `kerrInitialState`. */
export function kerrLocalDirection(r: number, mu: number, phi: number, rDot: number, muDot: number, a: number, lambda: number): Vec3 {
  const z = zamoFrame(r, mu, a);
  const s2 = Math.max(1 - mu * mu, 1e-12);
  const sinTheta = Math.sqrt(s2);
  const eLoc = (1 - z.omega * lambda) / z.alpha;
  const dr = rDot / (Math.sqrt(z.delta * z.sigma) * eLoc);
  const dth = -muDot / (sinTheta * Math.sqrt(z.sigma) * eLoc);
  const dph = -lambda / (z.varpi * eLoc);
  const n = Math.hypot(dr, dth, dph);
  // scene position unit vector of (θ, φ): x = sinθ cos φ_s ... with φ_s = −φ
  const az = -phi;
  const rHat = v(sinTheta * Math.cos(az), mu, sinTheta * Math.sin(az));
  const triad = sphericalTriad(rHat);
  return v(
    (dr * triad.r.x + dth * triad.theta.x + dph * triad.phi.x) / n,
    (dr * triad.r.y + dth * triad.theta.y + dph * triad.phi.y) / n,
    (dr * triad.r.z + dth * triad.theta.z + dph * triad.phi.z) / n,
  );
}

/**
 * Direction at infinity of an outward ray that has reached a large radius: the direction of its *coordinate* velocity
 * (ṙ, r θ̇, r sin θ φ̇) at that point, as a unit vector in scene axes. This is what the Schwarzschild tracer does with
 * φ∞ = φ + atan2(u, −u′): in Schwarzschild/Boyer–Lindquist coordinates the remaining swept angle equals the
 * tangent angle up to O(b³/r⁴) (≈ 2·10⁻⁶ rad for b = 15 M at r = 200 M). The *local-frame* direction would be off
 * by ≈ M b/r² (4·10⁻⁴ rad there), because a local frame's angles are measured against the curved metric.
 * On the spin axis (sin θ → 0) the local-frame direction is returned instead.
 */
export function kerrExitDirection(r: number, mu: number, phi: number, rDot: number, muDot: number, a: number, lambda: number, sin2Theta?: number): Vec3 {
  const s2 = sin2Theta ?? 1 - mu * mu;
  if (s2 < 1e-8) return kerrLocalDirection(r, mu, phi, rDot, muDot, a, lambda);
  const sinTheta = Math.sqrt(s2);
  const az = -phi;
  const triad = sphericalTriad(v(sinTheta * Math.cos(az), mu, sinTheta * Math.sin(az)));
  const cr = rDot;
  const cth = (-r * muDot) / sinTheta;
  const cph = r * sinTheta * -azimuthRate(r, mu, a, lambda, s2);
  const n = Math.hypot(cr, cth, cph);
  return v(
    (cr * triad.r.x + cth * triad.theta.x + cph * triad.phi.x) / n,
    (cr * triad.r.y + cth * triad.theta.y + cph * triad.phi.y) / n,
    (cr * triad.r.z + cth * triad.theta.z + cph * triad.phi.z) / n,
  );
}

/** Cubic Hermite interpolation on [0, 1] with end values y0, y1 and slopes (per unit s) m0, m1. */
function hermite(y0: number, m0: number, y1: number, m1: number, s: number): number {
  const s2 = s * s;
  const s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * y0 + (s3 - 2 * s2 + s) * m0 + (-2 * s3 + 3 * s2) * y1 + (s3 - s2) * m1;
}

/** d/ds of the cubic Hermite interpolant. */
function hermiteSlope(y0: number, m0: number, y1: number, m1: number, s: number): number {
  const s2 = s * s;
  return (6 * s2 - 6 * s) * y0 + (3 * s2 - 4 * s + 1) * m0 + (-6 * s2 + 6 * s) * y1 + (3 * s2 - 2 * s) * m1;
}

export function traceKerrRay(input: KerrRayInput): KerrRayResult {
  const { camPos, dir, spin: a, diskInner, diskOuter, maxSteps } = input;
  const angleStep = input.angleStep ?? KERR_RAY_SETTINGS.angleStep;
  const radialFraction = input.radialFraction ?? KERR_RAY_SETTINGS.radialFraction;
  const rExit = input.rExit ?? KERR_RAY_SETTINGS.rExit;
  const { horizonMargin, radialFloor, floorOneMinusMu2, floorLambda, floorSpeed } = KERR_RAY_SETTINGS;
  const poleApproach = input.poleApproach ?? KERR_RAY_SETTINGS.poleApproach;
  const azimuthStep = input.azimuthStep ?? KERR_RAY_SETTINGS.azimuthStep;

  const rPlus = outerHorizonRadius(a);
  const obs = kerrObserver(camPos);
  if (!(obs.r > rPlus + horizonMargin)) throw new RangeError(`observer must be outside the horizon, got r = ${obs.r}`);
  const s0 = kerrInitialState(obs, dir, a);
  const { lambda, eta } = s0;
  const bEff = Math.sqrt(Math.max(eta, 0) + lambda * lambda);
  const hAngle = angleStep / Math.max(bEff, 1e-3);

  let u = 1 / s0.r;
  let ud = -s0.rDot * u * u; // du/dσ = −ṙ/r²
  let mu = s0.mu;
  let mud = s0.muDot;
  let phi = s0.phi;
  // sin²θ next to the spin axis. 1 − μ² is useless there (μ rounds to 1 within ~10⁻⁷ in single precision, and the ray
  // may pass within 10⁻⁸ of the axis), and so is integrating q̇ = −2 μ μ̇ (it inherits the drift of the (μ, μ̇) pair,
  // which is as large as λ² itself). The polar equation has the exact first integral μ̇² = q (η + a² μ²) − λ² μ²;
  // solved for q it has only positive terms:
  //     sin²θ = (μ̇² + λ² μ²) / (η + a² μ²).
  // With it dφ/dσ = λ/q is a Lorentzian whose integral across the axis is exactly π sign(λ), whatever the drift in μ̇.
  // (η + a² μ² > 0 wherever the ray can be: μ̇² ≥ 0 and λ μ ≠ 0 force it; the floor is only for stray stage values.)
  const sin2 = (mm: number, md: number) => (md * md + lambda * lambda * mm * mm) / Math.max(eta + a * a * mm * mm, 1e-30);

  const crossings: DiskCrossing[] = [];
  let steps = 0;
  let winding = 0;
  let sig = 0;

  /** φ̇ of the *traced* (backward) ray = −φ̇ of the photon that really arrives. */
  const phiDot = (uu: number, mm: number, md: number) => -azimuthRate(1 / uu, mm, a, lambda, Math.max(sin2(mm, md), floorOneMinusMu2));
  const uAcc = (uu: number) => inverseRadialAcceleration(uu, a, lambda, eta);
  const uExit = 1 / rExit;
  const uCapture = 1 / (rPlus + horizonMargin);

  const finish = (status: RayStatus): KerrRayResult => {
    const base = { crossings, steps, impactParameter: bEff, lambda, eta, winding, sigma: sig, final: { r: 1 / u, rDot: -ud / (u * u), mu, muDot: mud, phi } };
    if (status === 'escaped') {
      const exitDir = kerrExitDirection(1 / u, mu, phi, -ud / (u * u), mud, a, lambda, sin2(mu, mud));
      const c = Math.min(1, Math.max(-1, dot3(exitDir, dir)));
      return { status, exitDir, deflection: Math.acos(c), ...base };
    }
    return { status, ...base };
  };

  const reportStep = input.onStep;
  const report = () => {
    if (!reportStep) return;
    const rr = 1 / u;
    const sn = Math.sqrt(Math.max(1 - mu * mu, 0));
    reportStep(v(rr * sn * Math.cos(-phi), rr * mu, rr * sn * Math.sin(-phi)));
  };
  report();

  while (steps < maxSteps) {
    if (u <= uExit * (1 + 1e-5) && ud < 0) return finish('escaped'); // r ≥ rExit and moving outward
    if (u > uCapture) return finish('captured');

    const rs = Math.max(1 / u - rPlus, radialFloor);
    const hRadial = (radialFraction * rs * u * u) / Math.max(Math.abs(ud), floorSpeed); // |ṙ| = |u̇|/u²
    const q = Math.max(sin2(mu, mud), floorOneMinusMu2);
    const hPhi = (azimuthStep * q) / Math.max(Math.abs(lambda), floorLambda); // Δφ of the λ/(1−μ²) term ≤ angleStep
    let h = Math.min(hRadial, hAngle, hPhi);
    const qDot = -2 * mu * mud;
    if (qDot < 0) h = Math.min(h, (poleApproach * q) / Math.max(-qDot, floorSpeed)); // heading for the axis: see the azimuth spike coming
    if (ud < 0) h = Math.min(h, (u - uExit) / -ud); // land the last step on r = rExit: every ray stops at the same radius

    // classical RK4 for the state (u, u̇, μ, μ̇, φ)
    const k1 = [ud, uAcc(u), mud, polarAcceleration(mu, a, lambda, eta), phiDot(u, mu, mud)] as const;
    const u2 = u + 0.5 * h * k1[0];
    const ud2 = ud + 0.5 * h * k1[1];
    const mu2 = mu + 0.5 * h * k1[2];
    const mud2 = mud + 0.5 * h * k1[3];
    const k2 = [ud2, uAcc(u2), mud2, polarAcceleration(mu2, a, lambda, eta), phiDot(u2, mu2, mud2)] as const;
    const u3 = u + 0.5 * h * k2[0];
    const ud3 = ud + 0.5 * h * k2[1];
    const mu3 = mu + 0.5 * h * k2[2];
    const mud3 = mud + 0.5 * h * k2[3];
    const k3 = [ud3, uAcc(u3), mud3, polarAcceleration(mu3, a, lambda, eta), phiDot(u3, mu3, mud3)] as const;
    const u4 = u + h * k3[0];
    const ud4 = ud + h * k3[1];
    const mu4 = mu + h * k3[2];
    const mud4 = mud + h * k3[3];
    const k4 = [ud4, uAcc(u4), mud4, polarAcceleration(mu4, a, lambda, eta), phiDot(u4, mu4, mud4)] as const;

    const w = h / 6;
    const uNew = u + w * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    const udNew = ud + w * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    const muNew = mu + w * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
    const mudNew = mud + w * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3]);
    const phiNew = phi + w * (k1[4] + 2 * k2[4] + 2 * k3[4] + k4[4]);
    steps += 1;
    winding += h * bEff;
    sig += h;

    if (mu * muNew < 0) {
      // The ray crossed the equatorial plane inside this step: find where, by cubic Hermite interpolation of μ
      // (end values and slopes are known), then interpolate u (→ r) and φ the same way.
      const phiDotNew = phiDot(uNew, muNew, mudNew);
      let s = mu / (mu - muNew);
      for (let i = 0; i < 4; i++) {
        const f = hermite(mu, h * mud, muNew, h * mudNew, s);
        const df = hermiteSlope(mu, h * mud, muNew, h * mudNew, s);
        s = Math.min(1, Math.max(0, s - f / (Math.abs(df) > 1e-12 ? df : 1e-12)));
      }
      const rc = 1 / hermite(u, h * ud, uNew, h * udNew, s);
      const phic = hermite(phi, h * k1[4], phiNew, h * phiDotNew, s);
      const az = -phic;
      crossings.push({
        index: crossings.length,
        radius: rc,
        azimuth: az - 2 * Math.PI * Math.floor((az + Math.PI) / (2 * Math.PI)),
        position: v(rc * Math.cos(az), 0, rc * Math.sin(az)),
        inDisk: rc >= diskInner && rc <= diskOuter,
        lambda,
      });
    }

    u = uNew;
    ud = udNew;
    mu = muNew;
    mud = mudNew;
    phi = phiNew;
    report();
  }
  return finish('unresolved');
}

/** Distance bound used by tests: exposed so they can state the capture margin. */
export const kerrCaptureRadius = (a: number): number => outerHorizonRadius(a) + KERR_RAY_SETTINGS.horizonMargin;

