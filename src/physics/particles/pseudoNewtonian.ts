/**
 * The "simplified" model of the experiments (decision P-23): Newtonian dynamics in the Paczyński–Wiita potential
 *
 *     Φ(r) = −M / (r − 2M),        a = −∇Φ = −M r̂ / (r − 2M)²        (G = c = 1, M = 1)
 *
 * (Paczyński & Wiita 1980). It is a cheap stand-in for the Schwarzschild geometry that gets three things right — the
 * marginally stable orbit at 6 M, the binding energy of that orbit (1/16 of rest mass-energy, against the exact 5.7 %) and the
 * Keplerian limit far away — and several things wrong, which the interface says out loud:
 *   • no time dilation, no redshift, no light-travel delay and no speed limit (v can exceed c close in, v_circ = √r/(r − 2));
 *   • no frame dragging and no spin at all (the Kerr spin has no effect in this model);
 *   • the perihelion advance is not the general-relativistic one;
 *   • light is a Newtonian corpuscle moving at c: it bends, but by half the real angle at large impact parameter
 *     (2M/b against the correct 4M/b — the 1801 value that Eddington's 1919 eclipse expedition ruled out).
 * "Captured" means reaching r = 2M, where the potential diverges (the pseudo-Newtonian stand-in for the horizon).
 *
 * Time is the Newtonian time of the model, identified with the coordinate time t of the full model so that both advance
 * together when launched side by side.
 */

import { PARTICLE_SETTINGS, type ParticleKind, type ParticleStatus } from './kerrParticle';
import type { Vec3 } from '../geodesics/schwarzschildRay';

export const PW_RADIUS = 2; // the singular radius of the potential, 2M
export const PW_ISCO = 6;

export const PW_SETTINGS = {
  /** Largest step as a fraction of the local dynamical time r/v, and of the free-fall time to the singularity. */
  stepFraction: 0.02,
  /** Largest step, M (grows with r like the Kerr engine's). */
  maxDt: 0.4,
  captureMargin: 0.01,
} as const;

export interface PwState {
  t: number;
  /** Position and velocity in scene axes (spin axis +Y; the model is spherical, the axis only fixes the picture). */
  x: Vec3;
  v: Vec3;
}

export const pwPotential = (r: number) => -1 / (r - PW_RADIUS);

/** Circular-orbit speed v = √r/(r − 2) and angular velocity Ω = v/r = 1/(√r (r − 2)). */
export const pwCircularSpeed = (r: number) => Math.sqrt(r) / (r - PW_RADIUS);

const norm = (a: Vec3) => Math.hypot(a.x, a.y, a.z);
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

function accel(x: Vec3): Vec3 {
  const r = norm(x);
  const k = -1 / ((r - PW_RADIUS) * (r - PW_RADIUS) * r);
  return { x: k * x.x, y: k * x.y, z: k * x.z };
}

type Y6 = [number, number, number, number, number, number];
const toY = (s: PwState): Y6 => [s.x.x, s.x.y, s.x.z, s.v.x, s.v.y, s.v.z];
function deriv(y: Y6): Y6 {
  const a = accel({ x: y[0], y: y[1], z: y[2] });
  return [y[3], y[4], y[5], a.x, a.y, a.z];
}
function rk4(y: Y6, h: number): Y6 {
  const f1 = deriv(y);
  const f2 = deriv(y.map((v, i) => v + 0.5 * h * f1[i]!) as Y6);
  const f3 = deriv(y.map((v, i) => v + 0.5 * h * f2[i]!) as Y6);
  const f4 = deriv(y.map((v, i) => v + h * f3[i]!) as Y6);
  return y.map((v, i) => v + (h / 6) * (f1[i]! + 2 * f2[i]! + 2 * f3[i]! + f4[i]!)) as Y6;
}

export interface PwSample {
  t: number;
  r: number;
  position: Vec3;
  velocity: Vec3;
  speed: number;
  status: ParticleStatus;
}

export class PseudoNewtonianParticle {
  status: ParticleStatus = 'flying';
  rMin: number;
  rMax: number;
  steps = 0;
  readonly kind: ParticleKind;
  /** Specific energy ½v² + Φ and angular momentum |r × v| at launch (conserved). */
  readonly energy: number;
  readonly angularMomentum: number;

  private prev: PwState;
  private cur: PwState;
  private readonly stepScale: number;

  constructor(start: PwState, kind: ParticleKind, options: { stepScale?: number } = {}) {
    this.kind = kind;
    this.stepScale = options.stepScale ?? 1;
    this.cur = { t: start.t, x: { ...start.x }, v: { ...start.v } };
    this.prev = this.cur;
    const r = norm(start.x);
    if (!(r > PW_RADIUS + PW_SETTINGS.captureMargin)) throw new RangeError(`launch point must be outside r = 2 M, got r = ${r}`);
    this.rMin = r;
    this.rMax = r;
    this.energy = 0.5 * dot(start.v, start.v) + pwPotential(r);
    this.angularMomentum = norm(cross(start.x, start.v));
  }

  get state(): PwState {
    return this.cur;
  }

  /** Revolutions around the Y axis so far (unwrapped by accumulating small azimuth changes). */
  private turnAngle = 0;
  private lastAz = NaN;
  get turns(): number {
    return Math.abs(this.turnAngle) / (2 * Math.PI);
  }

  private takeStep(): void {
    const s = this.cur;
    const r = norm(s.x);
    const speed = Math.max(norm(s.v), 1e-9);
    const hDyn = (PW_SETTINGS.stepFraction * r) / speed;
    const hFall = (0.1 * (r - PW_RADIUS)) / speed;
    const hFree = PW_SETTINGS.stepFraction * (r - PW_RADIUS) ** 1.5; // free-fall time to the singularity ~ (r − 2)^(3/2)
    const h = Math.min(hDyn, hFall, hFree, PW_SETTINGS.maxDt * Math.max(1, r / 25)) * this.stepScale;
    const y = rk4(toY(s), h);
    this.prev = s;
    this.cur = { t: s.t + h, x: { x: y[0], y: y[1], z: y[2] }, v: { x: y[3], y: y[4], z: y[5] } };
    this.steps += 1;
    const rn = norm(this.cur.x);
    this.rMin = Math.min(this.rMin, rn);
    this.rMax = Math.max(this.rMax, rn);
    const az = Math.atan2(this.cur.x.z, this.cur.x.x);
    if (Number.isFinite(this.lastAz)) {
      let d = az - this.lastAz;
      d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
      this.turnAngle += d;
    }
    this.lastAz = az;
    const radialOut = dot(this.cur.x, this.cur.v) > 0;
    if (rn <= PW_RADIUS + PW_SETTINGS.captureMargin) this.status = 'captured';
    else if (rn > PARTICLE_SETTINGS.rEscape && radialOut && (this.kind === 'photon' ? 0.5 - 1 / (rn - PW_RADIUS) > 0 : this.energy >= -PARTICLE_SETTINGS.unboundTolerance)) this.status = 'escaped';
    else if (rn > PARTICLE_SETTINGS.rBeyond && radialOut) this.status = 'beyond';
  }

  advanceTo(t: number): void {
    let n = 0;
    while (this.status === 'flying' && this.cur.t < t && n < PARTICLE_SETTINGS.maxStepsPerAdvance) {
      this.takeStep();
      n += 1;
    }
  }

  /** State at time t, cubic Hermite between the last two steps (only the last step is kept). */
  sample(t: number): PwSample {
    const a = this.prev;
    const b = this.cur;
    const h = b.t - a.t;
    const s = h > 0 ? Math.min(1, Math.max(0, (t - a.t) / h)) : 1;
    const fa = accel(a.x);
    const fb = accel(b.x);
    const s2 = s * s;
    const s3 = s2 * s;
    const h00 = 2 * s3 - 3 * s2 + 1;
    const h10 = s3 - 2 * s2 + s;
    const h01 = -2 * s3 + 3 * s2;
    const h11 = s3 - s2;
    const pos = (xa: number, va: number, xb: number, vb: number) => h00 * xa + h10 * h * va + h01 * xb + h11 * h * vb;
    // velocity: Hermite on v with the accelerations as slopes
    const vel = (va: number, aa: number, vb: number, ab: number) => h00 * va + h10 * h * aa + h01 * vb + h11 * h * ab;
    const position = { x: pos(a.x.x, a.v.x, b.x.x, b.v.x), y: pos(a.x.y, a.v.y, b.x.y, b.v.y), z: pos(a.x.z, a.v.z, b.x.z, b.v.z) };
    const velocity = { x: vel(a.v.x, fa.x, b.v.x, fb.x), y: vel(a.v.y, fa.y, b.v.y, fb.y), z: vel(a.v.z, fa.z, b.v.z, fb.z) };
    return { t: a.t + s * h, r: norm(position), position, velocity, speed: norm(velocity), status: this.status };
  }
}

export interface PwLaunch {
  position: Vec3;
  /** Unit direction of motion in scene axes. */
  direction: Vec3;
  /** Speed in units of c (the model does not enforce c; 1 for light). */
  speed: number;
  kind: ParticleKind;
}

export function createPseudoNewtonian(l: PwLaunch, options: { stepScale?: number } = {}): PseudoNewtonianParticle {
  const n = norm(l.direction);
  const speed = l.kind === 'photon' ? 1 : l.speed;
  return new PseudoNewtonianParticle(
    { t: 0, x: { ...l.position }, v: { x: (l.direction.x / n) * speed, y: (l.direction.y / n) * speed, z: (l.direction.z / n) * speed } },
    l.kind,
    options,
  );
}
