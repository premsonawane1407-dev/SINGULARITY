/**
 * Test particles in Kerr spacetime: timelike geodesics (probes, asteroids, stars) and null geodesics (photons),
 * moving *forward* in time — the CPU (float64) engine of the Milestone 07 experiments (decision P-23).
 *
 * Units G = c = 1, lengths in M, as everywhere. The hole sits at the origin, the spin axis is +Y of the scene and
 * Boyer–Lindquist (r, θ, φ) are tied to the scene exactly as in kerrRay.ts (cos θ = y/r, φ = −atan2(z, x)).
 *
 * ─ The method (same family as the ray tracer, see kerrRay.ts) ──────────────────────────────────────────
 * A test particle of rest mass m (m² = 1 for matter, 0 for light) has three constants of motion per unit mass:
 * the energy E = −p_t, the axial angular momentum L = p_φ and Carter's constant Q. With the "Mino time" σ
 * (dσ = dτ/Σ, Σ = r² + a² cos²θ) the equations separate (Carter 1968):
 *
 *     (dr/dσ)² = R(r) = [E(r² + a²) − aL]² − Δ [m² r² + (L − aE)² + Q]
 *     (dμ/dσ)² = Θμ(μ) = Q − (Q + L² + A) μ² + A μ⁴,        μ = cos θ,   A = a² (m² − E²)
 *     dφ/dσ = L/sin²θ − aE + a [E(r² + a²) − aL]/Δ
 *     dt/dσ = −a² E sin²θ + aL + (r² + a²) [E(r² + a²) − aL]/Δ
 *     dτ/dσ = Σ                                                   (proper time; matter only)
 *
 * and the second-order forms r̈ = ½ R′(r), μ̈ = ½ Θμ′(μ) are integrated with classical RK4 together with φ, t and τ
 * (no square roots, no turning-point logic; μ instead of θ removes the pole singularity). For m = 0, E = 1 these are
 * exactly the photon equations of kerrRay.ts (the ray tracer runs them backwards from the camera).
 *
 * The particle is advanced in *coordinate time* t (the clock of a distant observer, which is also the time the disk
 * rotates in): the engine takes Mino steps until t passes the requested time and interpolates between the last two
 * steps with cubic Hermite polynomials. A matter particle that falls toward the horizon appears to slow down and
 * freeze there as seen from far away (t → ∞ as r → r₊); it is declared captured when r < r₊ + `horizonMargin`,
 * which happens after a finite, modest coordinate time (≈ 2 r₊ ln(1/margin) of "freezing").
 *
 * ─ The launch map ──────────────────────────────────────────────────────────────────────────────────
 * The launcher gives a position and a velocity (or direction) in the frame of the local zero-angular-momentum
 * observer (ZAMO). With p_(0) = γ, p_(i) = γ v n_i (matter) or p_(0) = 1, p_(i) = n_i (light) in the ZAMO frame:
 *     L = ϖ p_(φ)        E = α p_(0) + ω L        p_θ = √Σ p_(θ)        dr/dσ = √(ΣΔ) p_(r)
 *     Q = p_θ² + cos²θ [a² (m² − E²) + (A_Kerr/Σ) p_(φ)²]                 (A_Kerr = (r²+a²)² − a²Δ sin²θ)
 * The result satisfies (dr/dσ)² = R(r₀) and (dμ/dσ)² = Θμ(μ₀) — a check that the tests make, and one that holds only
 * if the map is right, because R and Θ are independent expressions of the same four-momentum.
 */

import { outerHorizonRadius, zamoFrame } from '../calculations/Kerr';
import { sphericalTriad } from '../geodesics/kerrRay';
import type { Vec3 } from '../geodesics/schwarzschildRay';

export const PARTICLE_SETTINGS = {
  /** Largest change of an angle (θ or φ) per step, radians. */
  angleStep: 0.04,
  /** A step may change the distance from the horizon, r − r₊, by at most this fraction (and r itself by this fraction). */
  radialFraction: 0.04,
  /** Largest coordinate-time step, M, at r ≤ 25 M; it grows in proportion to r beyond that (far from the hole nothing happens quickly). */
  maxDt: 0.4,
  /** Largest relative change of sin²θ per step for a particle heading for the spin axis (the azimuth spike, see kerrRay.ts). */
  poleApproach: 0.8,
  /**
   * Next to the spin axis sin²θ(σ) ≈ q_min + c σ² has a minimum, and φ̇ = L/sin²θ a sharp peak of width √(q_min/c) that swings φ
   * by π: a step may not exceed this fraction of that width, evaluated as `poleCurvature · √(sin²θ / |d²(sin²θ)/dσ²|)`, for sin²θ < 0.05.
   */
  poleCurvature: 0.15,
  /** Largest change of φ caused by the L/sin²θ term in one step, radians. */
  azimuthStep: 0.02,
  /** Matter or light that gets within r₊ + this is captured. */
  horizonMargin: 0.01,
  /** An unbound particle beyond this radius, moving outward, has escaped. */
  rEscape: 400,
  /** A bound particle beyond this radius has left the scene (it will come back, but not in a time anyone watches). */
  rBeyond: 3000,
  floorQ: 1e-18,
  /**
   * |L| is kept at least this large (sign kept). A particle that goes exactly over a pole has L = 0, and the coordinate φ
   * must then jump by π there; with |L| = 10⁻⁶ it swings through π continuously in a short stretch of Mino time that the
   * azimuth step limit resolves. The orbit changes by less than 10⁻⁶ M. (Same device as the ray tracer, kerrRay.ts.)
   */
  floorLambda: 1e-6,
  /** A particle with E ≥ 1 − this is unbound (E = 1 launches are only ever 1 to within rounding). */
  unboundTolerance: 1e-9,
  floorSpeed: 1e-12,
  /** Hard cap on steps in one `advanceTo` call (safety net). */
  maxStepsPerAdvance: 200000,
} as const;

export type ParticleKind = 'massive' | 'photon';
export type ParticleStatus = 'flying' | 'captured' | 'escaped' | 'beyond';

export interface ParticleConstants {
  /** Spin a/M. */
  a: number;
  /** Energy per unit mass (matter) or per unit local energy of the launch (light): E = −p_t. */
  E: number;
  /** Axial angular momentum L = p_φ (same normalisation as E). */
  L: number;
  /** Carter's constant. */
  Q: number;
  /** m²: 1 for matter, 0 for light. */
  mass2: 0 | 1;
}

/** The integrated state. σ is Mino time; dots are d/dσ. */
export interface ParticleState {
  sigma: number;
  /** Coordinate time. */
  t: number;
  /** Proper time (matter); 0 for light. */
  tau: number;
  r: number;
  rd: number;
  mu: number;
  mud: number;
  /** Boyer–Lindquist φ (the scene azimuth is −φ). */
  phi: number;
}

// ── the separated equations ───────────────────────────────────────────────────────────────────────

const delta = (r: number, a: number) => r * r - 2 * r + a * a;

/** P(r) = E(r² + a²) − aL */
const bigP = (r: number, c: ParticleConstants) => c.E * (r * r + c.a * c.a) - c.a * c.L;

/** R(r): (dr/dσ)² */
export function particleRadialPotential(r: number, c: ParticleConstants): number {
  const p = bigP(r, c);
  const k = c.mass2 * r * r + (c.L - c.a * c.E) ** 2 + c.Q;
  return p * p - delta(r, c.a) * k;
}

/** ½ R′(r): d²r/dσ² */
export function particleRadialAcceleration(r: number, c: ParticleConstants): number {
  const p = bigP(r, c);
  const k = c.mass2 * r * r + (c.L - c.a * c.E) ** 2 + c.Q;
  return 2 * r * c.E * p - (r - 1) * k - delta(r, c.a) * c.mass2 * r;
}

/**
 * The same radial equation in u = 1/r, which is what the integrator actually steps (dσ unchanged):
 *   (du/dσ)² = U(u) = u⁴ R(1/u) = (E + (a²E − aL)u²)² − (1 − 2u + a²u²)(m² + K u²),    K = (L − aE)² + Q.
 * For r ≫ M this is E² − m² … with u growing *linearly* in σ, so RK4 is nearly exact where R(r) ~ E²r⁴ would make the
 * small centrifugal and relativistic terms drown in the truncation error of the dominant one (the reason the ray tracer
 * also steps u).
 */
export function particleUPotential(u: number, c: ParticleConstants): number {
  const g = c.a * c.a * c.E - c.a * c.L;
  const head = c.E + g * u * u;
  const K = (c.L - c.a * c.E) ** 2 + c.Q;
  return head * head - (1 - 2 * u + c.a * c.a * u * u) * (c.mass2 + K * u * u);
}

/** ½ U′(u): d²u/dσ² */
export function particleUAcceleration(u: number, c: ParticleConstants): number {
  const g = c.a * c.a * c.E - c.a * c.L;
  const K = (c.L - c.a * c.E) ** 2 + c.Q;
  return 2 * g * u * (c.E + g * u * u) + (1 - c.a * c.a * u) * (c.mass2 + K * u * u) - (1 - 2 * u + c.a * c.a * u * u) * K * u;
}

const polarA = (c: ParticleConstants) => c.a * c.a * (c.mass2 - c.E * c.E);

/** Θμ(μ): (dμ/dσ)² */
export function particlePolarPotential(mu: number, c: ParticleConstants): number {
  const m2 = mu * mu;
  const A = polarA(c);
  return c.Q - (c.Q + c.L * c.L + A) * m2 + A * m2 * m2;
}

/** ½ Θμ′(μ): d²μ/dσ² */
export function particlePolarAcceleration(mu: number, c: ParticleConstants): number {
  const A = polarA(c);
  return -(c.Q + c.L * c.L + A) * mu + 2 * A * mu * mu * mu;
}

/**
 * sin²θ. Away from the axis 1 − μ² is exact enough; next to it (< 10⁻³) the polar equation's first integral
 * μ̇² = q (Q − Aμ²) − L²μ² solved for q has no cancellation (see kerrRay.ts for why this matters at the spin axis).
 */
export function particleSin2Theta(mu: number, mud: number, c: ParticleConstants): number {
  const direct = 1 - mu * mu;
  if (direct > 1e-3) return direct;
  const denom = c.Q - polarA(c) * mu * mu;
  if (denom > 1e-8) return Math.max((mud * mud + c.L * c.L * mu * mu) / denom, PARTICLE_SETTINGS.floorQ);
  return Math.max(direct, PARTICLE_SETTINGS.floorQ);
}

/** dφ/dσ */
export function particleAzimuthRate(r: number, q: number, c: ParticleConstants): number {
  return c.L / q - c.a * c.E + (c.a * bigP(r, c)) / delta(r, c.a);
}

/** dt/dσ */
export function particleTimeRate(r: number, q: number, c: ParticleConstants): number {
  return -c.a * c.a * c.E * q + c.a * c.L + ((r * r + c.a * c.a) * bigP(r, c)) / delta(r, c.a);
}

const sigmaOf = (r: number, mu: number, a: number) => r * r + a * a * mu * mu;

/** Scene position of Boyer–Lindquist (r, μ = cos θ, φ); `sin2` may carry sin²θ when 1 − μ² is not accurate enough. */
export function sceneFromBoyerLindquist(r: number, mu: number, phi: number, sin2?: number): Vec3 {
  const s = Math.sqrt(Math.max(sin2 ?? 1 - mu * mu, 0));
  const az = -phi;
  return { x: r * s * Math.cos(az), y: r * mu, z: r * s * Math.sin(az) };
}

// ── the launch map ────────────────────────────────────────────────────────────────────────────────

export interface LaunchInput {
  /** Spin a/M. */
  a: number;
  kind: ParticleKind;
  /** Position in scene coordinates (M), outside the horizon. */
  position: Vec3;
  /** Unit direction of motion in the ZAMO frame at the position, written in scene axes. */
  direction: Vec3;
  /** Speed v/c relative to the ZAMO, 0 ≤ v < 1 (matter only; light always moves at 1). */
  speed: number;
}

export interface Launch {
  constants: ParticleConstants;
  state: ParticleState;
  /** Local energy measured by the ZAMO per unit mass (the Lorentz factor γ of matter; 1 for light). */
  localEnergy: number;
}

/** Constants of motion and the starting state of a particle launched with `input` (the map is described in the file header). */
export function launchParticle(input: LaunchInput): Launch {
  const { a, kind, position } = input;
  const mass2 = kind === 'massive' ? 1 : 0;
  const r = Math.hypot(position.x, position.y, position.z);
  if (!(r > outerHorizonRadius(a) + PARTICLE_SETTINGS.horizonMargin)) throw new RangeError(`launch point must be outside the horizon, got r = ${r}`);
  if (kind === 'massive' && !(input.speed >= 0 && input.speed < 1)) throw new RangeError(`speed must be in [0, 1), got ${input.speed}`);
  const mu = position.y / r;
  const rho = Math.hypot(position.x, position.z);
  const sinTheta = Math.max(rho / r, 1e-9);
  const s2 = sinTheta * sinTheta;
  const triad = sphericalTriad(position);
  const nr = input.direction.x * triad.r.x + input.direction.y * triad.r.y + input.direction.z * triad.r.z;
  const nth = input.direction.x * triad.theta.x + input.direction.y * triad.theta.y + input.direction.z * triad.theta.z;
  const nph = input.direction.x * triad.phi.x + input.direction.y * triad.phi.y + input.direction.z * triad.phi.z;
  const norm = Math.hypot(nr, nth, nph);
  const z = zamoFrame(r, mu, a, s2);

  const gamma = kind === 'massive' ? 1 / Math.sqrt(1 - input.speed * input.speed) : 1;
  const pLocal = kind === 'massive' ? gamma * input.speed : 1; // |p| in the ZAMO frame
  const pr = (pLocal * nr) / norm;
  const pth = (pLocal * nth) / norm;
  const pph = (pLocal * nph) / norm;

  let L = z.varpi * pph;
  if (Math.abs(L) < PARTICLE_SETTINGS.floorLambda) L = (pph < 0 ? -1 : 1) * PARTICLE_SETTINGS.floorLambda;
  const E = z.alpha * gamma + z.omega * L;
  const pTheta = Math.sqrt(z.sigma) * pth;
  const bigA = (r * r + a * a) ** 2 - a * a * z.delta * s2;
  const Q = pTheta * pTheta + mu * mu * (a * a * (mass2 - E * E) + (bigA / z.sigma) * pph * pph);
  const constants: ParticleConstants = { a, E, L, Q: Math.max(Q, 0), mass2 };
  const state: ParticleState = {
    sigma: 0,
    t: 0,
    tau: 0,
    r,
    rd: Math.sqrt(z.delta * z.sigma) * pr,
    mu,
    mud: -sinTheta * pTheta,
    phi: -Math.atan2(position.z, position.x),
  };
  return { constants, state, localEnergy: gamma };
}

/**
 * Direction of motion in the ZAMO frame (scene axes) from a heading and a tilt, the way the launcher states it:
 * heading 0 = along the disk's sense of rotation (+φ), +90° = straight outward (+r̂), −90° = straight inward, ±180° = against the rotation;
 * tilt = angle out of the local horizontal plane (the plane of constant r), positive toward the north pole (+Y).
 */
export function directionFromHeading(position: Vec3, headingRad: number, tiltRad: number): Vec3 {
  const t = sphericalTriad(position);
  const h = Math.cos(tiltRad);
  const alongPhi = h * Math.cos(headingRad);
  const alongR = h * Math.sin(headingRad);
  const north = -Math.sin(tiltRad); // θ̂ points south (increasing θ)
  return {
    x: alongPhi * t.phi.x + alongR * t.r.x + north * t.theta.x,
    y: alongPhi * t.phi.y + alongR * t.r.y + north * t.theta.y,
    z: alongPhi * t.phi.z + alongR * t.r.z + north * t.theta.z,
  };
}

// ── local readouts ────────────────────────────────────────────────────────────────────────────────

export interface LocalMotion {
  /** Energy per unit mass in the ZAMO frame: the Lorentz factor γ of matter; for light the local energy in the units of the launch (1 at launch). */
  gamma: number;
  /** Speed relative to the local ZAMO (1 for light). */
  speed: number;
  /** Components of the velocity in the ZAMO frame, along r̂, θ̂, φ̂ (unit-speed fractions). */
  radial: number;
  polar: number;
  azimuthal: number;
  /** dt/dτ of matter: how much slower the particle's clock runs than a distant clock (time dilation, ≥ 1 for bound motion near the hole). */
  timeDilation: number;
}

export function localMotion(s: ParticleState, c: ParticleConstants): LocalMotion {
  const q = particleSin2Theta(s.mu, s.mud, c);
  const sinTheta = Math.sqrt(q);
  const z = zamoFrame(s.r, s.mu, c.a, q);
  const eLoc = (c.E - z.omega * c.L) / z.alpha; // p_(0) in the ZAMO frame
  const pph = c.L / z.varpi; // z.varpi² = A sin²θ/Σ
  const pr = s.rd / Math.sqrt(z.delta * z.sigma);
  const pth = -s.mud / (sinTheta * Math.sqrt(z.sigma));
  const radial = pr / eLoc; // v = p/p_(0), for matter and light alike
  const polar = pth / eLoc;
  const azimuthal = pph / eLoc;
  const speed = Math.hypot(radial, polar, azimuthal);
  return {
    gamma: eLoc,
    speed,
    radial,
    polar,
    azimuthal,
    timeDilation: c.mass2 === 1 ? particleTimeRate(s.r, q, c) / sigmaOf(s.r, s.mu, c.a) : Number.POSITIVE_INFINITY,
  };
}

/** Speed (v/c, in the ZAMO frame) of a circular equatorial orbit at radius r that moves in the +φ direction (`retrograde` false) or the −φ direction. */
export function circularSpeed(r: number, a: number, retrograde = false): number {
  // A circular orbit against the hole's turning (a < 0 for +φ motion) is the mirror image: use a → −a for −φ motion.
  const aa = retrograde ? -a : a;
  const d = Math.pow(r, 1.5) - 3 * Math.sqrt(r) + 2 * aa;
  if (!(d > 0)) return NaN; // inside the photon orbit there is no circular orbit
  const eC = (Math.pow(r, 1.5) - 2 * Math.sqrt(r) + aa) / (Math.pow(r, 0.75) * Math.sqrt(d));
  const lC = (r * r - 2 * aa * Math.sqrt(r) + aa * aa) / (Math.pow(r, 0.75) * Math.sqrt(d));
  const z = zamoFrame(r, 0, aa);
  const gamma = (eC - z.omega * lC) / z.alpha;
  return Math.sqrt(Math.max(0, 1 - 1 / (gamma * gamma)));
}

/**
 * Speed (v/c, ZAMO frame) that makes E = 1 — marginally unbound, "escape speed" — when moving along the direction whose
 * azimuthal component is `nPhi` (the cosine of the angle to φ̂): γ (α + ω ϖ v nφ) = 1.
 */
export function escapeSpeed(r: number, mu: number, a: number, nPhi: number): number {
  const z = zamoFrame(r, mu, a);
  const c = z.omega * z.varpi * nPhi;
  const root = c * c + 1 - z.alpha * z.alpha;
  return (-z.alpha * c + Math.sqrt(Math.max(root, 0))) / (c * c + 1);
}

// ── the integrator ────────────────────────────────────────────────────────────────────────────────

type Vec7 = [number, number, number, number, number, number, number]; // u = 1/r, u̇, μ, μ̇, φ, t, τ

function toVec(s: ParticleState): Vec7 {
  const u = 1 / s.r;
  return [u, -s.rd * u * u, s.mu, s.mud, s.phi, s.t, s.tau];
}

function rates(y: Vec7, c: ParticleConstants): Vec7 {
  const u = y[0];
  const r = 1 / u;
  const mu = y[2];
  const q = particleSin2Theta(mu, y[3], c);
  return [y[1], particleUAcceleration(u, c), y[3], particlePolarAcceleration(mu, c), particleAzimuthRate(r, q, c), particleTimeRate(r, q, c), c.mass2 === 1 ? sigmaOf(r, mu, c.a) : 0];
}

function rk4(y: Vec7, f0: Vec7, h: number, c: ParticleConstants): Vec7 {
  const at = (k: Vec7, w: number): Vec7 => y.map((v, i) => v + w * k[i]!) as Vec7;
  const k2 = rates(at(f0, 0.5 * h), c);
  const k3 = rates(at(k2, 0.5 * h), c);
  const k4 = rates(at(k3, h), c);
  return y.map((v, i) => v + (h / 6) * (f0[i]! + 2 * k2[i]! + 2 * k3[i]! + k4[i]!)) as Vec7;
}

/** Cubic Hermite interpolation on [0, 1] with end values y0, y1 and slopes m0, m1 per unit s. */
function hermite(y0: number, m0: number, y1: number, m1: number, s: number): number {
  const s2 = s * s;
  const s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * y0 + (s3 - 2 * s2 + s) * m0 + (-2 * s3 + 3 * s2) * y1 + (s3 - s2) * m1;
}

function stateFromVec(y: Vec7, sigma: number): ParticleState {
  const r = 1 / y[0];
  return { sigma, r, rd: -y[1] * r * r, mu: y[2], mud: y[3], phi: y[4], t: y[5], tau: y[6] };
}

/** What a particle is doing at a given coordinate time. */
export interface ParticleSample {
  t: number;
  tau: number;
  r: number;
  mu: number;
  phi: number;
  position: Vec3;
  state: ParticleState;
  status: ParticleStatus;
}

export class KerrParticle {
  readonly constants: ParticleConstants;
  readonly kind: ParticleKind;
  status: ParticleStatus = 'flying';
  /** Smallest and largest r met so far (periapsis and apoapsis once an orbit is complete). */
  rMin: number;
  rMax: number;
  steps = 0;

  /** The last two integrated states in the stepped variables (u = 1/r, …) and their rates, for interpolation. */
  private yPrev: Vec7;
  private yCur: Vec7;
  private sigmaPrev = 0;
  private sigmaCur = 0;
  private fPrev: Vec7;
  private fCur: Vec7;
  private cur: ParticleState;
  private readonly phiStart: number;
  private readonly rPlus: number;
  /** Multiplies every step limit (< 1 = finer steps): used by the convergence tests. */
  private readonly stepScale: number;

  constructor(launch: Launch, kind: ParticleKind, options: { stepScale?: number } = {}) {
    this.stepScale = options.stepScale ?? 1;
    this.constants = launch.constants;
    this.kind = kind;
    this.rPlus = outerHorizonRadius(launch.constants.a);
    this.yCur = toVec(launch.state);
    this.yPrev = this.yCur;
    this.cur = stateFromVec(this.yCur, 0);
    this.fCur = rates(this.yCur, this.constants);
    this.fPrev = this.fCur;
    this.rMin = launch.state.r;
    this.rMax = launch.state.r;
    this.phiStart = launch.state.phi;
  }

  /** The most recent integrated state (slightly ahead of the time last asked for). */
  get state(): ParticleState {
    return this.cur;
  }

  /** Revolutions around the spin axis so far. */
  get turns(): number {
    return Math.abs(this.cur.phi - this.phiStart) / (2 * Math.PI);
  }

  /** Mino step for the current state: the smallest of the radial, angular and time limits. */
  private chooseStep(s: ParticleState, f: Vec7): number {
    const k = PARTICLE_SETTINGS;
    const c = this.constants;
    const gap = Math.max(s.r - this.rPlus, 1e-3);
    const hRadial = (k.radialFraction * Math.min(gap, s.r)) / Math.max(Math.abs(s.rd), k.floorSpeed);
    const q = particleSin2Theta(s.mu, s.mud, c);
    const thetaRate = Math.abs(s.mud) / Math.sqrt(Math.max(q, k.floorQ));
    const hTheta = k.angleStep / Math.max(thetaRate, k.floorSpeed);
    const A = polarA(c);
    const polarFreq = Math.sqrt(Math.abs(c.Q + c.L * c.L + A)) + Math.sqrt(Math.abs(A));
    const hPolarFreq = 0.15 / Math.max(polarFreq, 1e-6);
    const hPhi = (k.azimuthStep * q) / Math.max(Math.abs(c.L), k.floorLambda);
    const hPhiTotal = k.angleStep / Math.max(Math.abs(f[4]!), k.floorSpeed);
    const hTime = (k.maxDt * Math.max(1, s.r / 25)) / Math.max(Math.abs(f[5]!), k.floorSpeed);
    let h = Math.min(hRadial, hTheta, hPolarFreq, hPhi, hPhiTotal, hTime);
    const qDot = -2 * s.mu * s.mud;
    if (qDot < 0) h = Math.min(h, (k.poleApproach * q) / Math.max(-qDot, k.floorSpeed));
    if (q < 0.05) {
      const qDDot = -2 * (s.mud * s.mud + s.mu * particlePolarAcceleration(s.mu, c));
      h = Math.min(h, (k.poleCurvature * Math.sqrt(q)) / Math.sqrt(Math.max(Math.abs(qDDot), k.floorSpeed)));
    }
    return h * this.stepScale;
  }

  private takeStep(): void {
    const s = this.cur;
    const h = this.chooseStep(s, this.fCur);
    const y = rk4(this.yCur, this.fCur, h, this.constants);
    this.yPrev = this.yCur;
    this.fPrev = this.fCur;
    this.sigmaPrev = this.sigmaCur;
    this.yCur = y;
    this.sigmaCur = this.sigmaCur + h;
    this.fCur = rates(y, this.constants);
    const next = stateFromVec(y, this.sigmaCur);
    this.cur = next;
    this.steps += 1;
    this.rMin = Math.min(this.rMin, next.r);
    this.rMax = Math.max(this.rMax, next.r);

    const k = PARTICLE_SETTINGS;
    const c = this.constants;
    if (next.r <= this.rPlus + k.horizonMargin) this.status = 'captured';
    else if (next.r > k.rEscape && next.rd > 0 && (c.mass2 === 0 || c.E >= 1 - k.unboundTolerance)) this.status = 'escaped';
    else if (next.r > k.rBeyond && next.rd > 0) this.status = 'beyond';
  }

  /** Integrate until the coordinate time reaches `t` (or the particle is captured / has left). */
  advanceTo(t: number): void {
    let n = 0;
    while (this.status === 'flying' && this.cur.t < t && n < PARTICLE_SETTINGS.maxStepsPerAdvance) {
      this.takeStep();
      n += 1;
    }
  }

  /**
   * State at coordinate time `t`, interpolated between the last two steps with cubic Hermite polynomials in the stepped
   * variables. Only the last step is kept: a time before it returns its start (the engine moves forward only; rewinding means
   * launching again).
   */
  sample(t: number): ParticleSample {
    const h = this.sigmaCur - this.sigmaPrev;
    const yA = this.yPrev;
    const yB = this.yCur;
    const hermiteAt = (i: number, s: number) => hermite(yA[i]!, h * this.fPrev[i]!, yB[i]!, h * this.fCur[i]!, s);
    let s = 1;
    if (yB[5] > yA[5] && t < yB[5]) {
      s = Math.min(1, Math.max(0, (t - yA[5]) / (yB[5] - yA[5])));
      for (let i = 0; i < 4; i++) {
        const f = hermiteAt(5, s) - t;
        const df = (hermiteAt(5, s + 1e-6) - hermiteAt(5, s - 1e-6)) / 2e-6;
        if (!(Math.abs(df) > 1e-12)) break;
        s = Math.min(1, Math.max(0, s - f / df));
      }
    }
    const y: Vec7 = [hermiteAt(0, s), hermiteAt(1, s), Math.max(-1, Math.min(1, hermiteAt(2, s))), hermiteAt(3, s), hermiteAt(4, s), hermiteAt(5, s), hermiteAt(6, s)];
    const state = stateFromVec(y, this.sigmaPrev + s * h);
    const q = particleSin2Theta(state.mu, state.mud, this.constants);
    return { t: state.t, tau: state.tau, r: state.r, mu: state.mu, phi: state.phi, position: sceneFromBoyerLindquist(state.r, state.mu, state.phi, q), state, status: this.status };
  }
}

/** Convenience: launch and wrap in an engine. */
export function createParticle(input: LaunchInput, options: { stepScale?: number } = {}): KerrParticle {
  return new KerrParticle(launchParticle(input), input.kind, options);
}
