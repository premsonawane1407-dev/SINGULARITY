import type { Vec3 } from '../../camera/orbitMath';
import { outerHorizonRadius } from '../calculations/Kerr';
import { sphericalTriad } from '../geodesics/kerrRay';
import { KerrParticle, launchParticle, localMotion, type ParticleSample } from '../particles/kerrParticle';
import { kerrTidal, tidalAccelerationInG } from '../particles/tidal';
import { composeVelocities } from './observer';

/**
 * The player's ship (Milestone 08, decision P-27): a massive test particle in Kerr spacetime that the pilot can push.
 *
 * Between burns the ship follows an exact geodesic of the full-geodesic engine (src/physics/particles/kerrParticle.ts). A burn is an
 * instantaneous change of the ship's velocity as the *pilot* measures it; it is applied by relativistic velocity addition on the
 * velocity relative to the local ZAMO, and the particle is launched again from the same place with the new velocity. A continuous
 * thrust is a sequence of small burns, one per frame, so no approximation beyond that sampling is involved.
 *
 * Fuel is a budget of rapidity (artanh of the speed gained in the pilot's own frame): rapidities add along a line, which is exactly
 * the relativistic rocket equation with a fixed exhaust speed (Δη = (v_e / c) ln(m₀/m₁)).
 *
 * Conventions: positions and velocities are in scene axes; a velocity is the one relative to the ZAMO at the ship's position, written
 * in that observer's frame through the spherical triad (r̂, θ̂, φ̂) of the scene, as in the ray tracer.
 */

export type ShipStatus = 'flying' | 'horizon' | 'lost';

export interface ShipStart {
  /** Position, M (scene axes), outside the horizon. */
  position: Vec3;
  /** Velocity relative to the local ZAMO (c = 1), |β| < 1. */
  beta: Vec3;
}

export interface ShipConfig {
  spin: number;
  /** Rapidity the burns may spend in total. */
  fuel: number;
}

/** The ship is no longer drawn (and the run ends) when the particle is closer than this to the horizon, M. */
export const HORIZON_CONTACT = 0.01;
/** Largest speed the ship is allowed (c = 1): the Lorentz factor is then ≈ 224. */
export const MAX_SPEED = 0.99999;
/** Farther than this the ship is lost (it would take an eternity to come back). */
export const LOST_RADIUS = 400;

const len = (a: Vec3) => Math.hypot(a.x, a.y, a.z);
const scaled = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });

/** ZAMO-frame velocity of a state, written in scene axes. */
function betaOf(sample: ParticleSample, engine: KerrParticle): Vec3 {
  const m = localMotion(sample.state, engine.constants);
  const t = sphericalTriad(sample.position);
  return {
    x: m.radial * t.r.x + m.polar * t.theta.x + m.azimuthal * t.phi.x,
    y: m.radial * t.r.y + m.polar * t.theta.y + m.azimuthal * t.phi.y,
    z: m.radial * t.r.z + m.polar * t.theta.z + m.azimuthal * t.phi.z,
  };
}

export class Ship {
  readonly spin: number;
  status: ShipStatus = 'flying';
  /** Rapidity left in the tank, and in total at the start. */
  fuel: number;
  readonly fuelStart: number;
  /** Smallest and largest radius reached. */
  rMin: number;
  rMax: number;
  /** Largest tidal stretch met, in M⁻² (see `tideInG` for a body). */
  maxStretch = 0;

  private engine: KerrParticle;
  private now: ParticleSample;
  private tOffset = 0;
  private tauOffset = 0;
  private readonly rPlus: number;

  constructor(config: ShipConfig, start: ShipStart) {
    this.spin = config.spin;
    this.fuel = config.fuel;
    this.fuelStart = config.fuel;
    this.rPlus = outerHorizonRadius(config.spin);
    this.engine = this.launchFrom(start.position, start.beta);
    this.now = this.engine.sample(0);
    this.rMin = this.now.r;
    this.rMax = this.now.r;
  }

  private launchFrom(position: Vec3, beta: Vec3): KerrParticle {
    const speed = Math.min(len(beta), MAX_SPEED);
    const direction = speed > 1e-12 ? scaled(beta, 1 / len(beta)) : scaled(position, 1 / len(position));
    return new KerrParticle(launchParticle({ a: this.spin, kind: 'massive', position, direction, speed }), 'massive');
  }

  // ── what the pilot and the renderer need ─────────────────────────────────────────────────────

  get position(): Vec3 {
    return this.now.position;
  }
  get r(): number {
    return this.now.r;
  }
  /** cos θ of the position. */
  get mu(): number {
    return this.now.mu;
  }
  /** Coordinate time (the distant clock), M. */
  get t(): number {
    return this.tOffset + this.now.t;
  }
  /** The ship's own clock, M. */
  get tau(): number {
    return this.tauOffset + this.now.tau;
  }
  /** Velocity relative to the local ZAMO, scene axes. */
  get beta(): Vec3 {
    return betaOf(this.now, this.engine);
  }
  get speed(): number {
    return len(this.beta);
  }
  get gamma(): number {
    return localMotion(this.now.state, this.engine.constants).gamma;
  }
  /** dt/dτ: seconds on the distant clock per second of the ship's clock. */
  get timeDilation(): number {
    return localMotion(this.now.state, this.engine.constants).timeDilation;
  }
  /** Energy per unit rest mass at infinity (E < 1: bound). */
  get energy(): number {
    return this.engine.constants.E;
  }
  /** Angular momentum about the spin axis per unit rest mass. */
  get angularMomentum(): number {
    return this.engine.constants.L;
  }
  /** Fuel left as a fraction of the tank. */
  get fuelFraction(): number {
    return this.fuelStart > 0 ? Math.max(0, this.fuel / this.fuelStart) : 0;
  }
  /** Distance above the horizon, M. */
  get altitude(): number {
    return this.now.r - this.rPlus;
  }
  /** Radial range of the present geodesic since the last burn (periapsis and apoapsis of a completed orbit). */
  get orbitRange(): { rMin: number; rMax: number } {
    return { rMin: this.engine.rMin, rMax: this.engine.rMax };
  }

  /** Tidal stretch along the worst direction, M⁻², and in g across `lengthMetres` for a hole of `massSolar` M☉. */
  tide(massSolar: number, lengthMetres = 2): { stretch: number; squeeze: number; g: number } {
    const tide = kerrTidal(this.now.state, this.engine.constants);
    return { stretch: tide.stretch, squeeze: tide.squeeze, g: tidalAccelerationInG(tide.stretch, massSolar, lengthMetres) };
  }

  // ── motion ───────────────────────────────────────────────────────────────────────────────────

  /** Coast to coordinate time `t` (the distant clock). Does nothing once the run is over. */
  advanceTo(t: number): void {
    if (this.status !== 'flying') return;
    const tp = Math.max(0, t - this.tOffset);
    this.engine.advanceTo(tp);
    if (this.engine.status === 'captured') {
      this.status = 'horizon';
      this.now = this.engine.sample(this.engine.state.t);
    } else if (this.engine.status === 'escaped' || this.engine.status === 'beyond' || this.engine.state.r > LOST_RADIUS) {
      this.status = 'lost';
      this.now = this.engine.sample(tp);
    } else {
      this.now = this.engine.sample(tp);
    }
    this.rMin = Math.min(this.rMin, this.now.r, this.engine.rMin);
    this.rMax = Math.max(this.rMax, this.now.r);
    const stretch = kerrTidal(this.now.state, this.engine.constants).stretch;
    if (Number.isFinite(stretch)) this.maxStretch = Math.max(this.maxStretch, stretch);
  }

  /**
   * Change the velocity by `delta`, measured by the pilot (a vector in the pilot's axes, |δ| < 1). Costs artanh|δ| of fuel; if the
   * tank holds less, the burn is shortened. Returns the rapidity actually spent.
   */
  burn(delta: Vec3): number {
    if (this.status !== 'flying') return 0;
    let magnitude = len(delta);
    if (magnitude < 1e-14) return 0;
    const wanted = Math.atanh(Math.min(magnitude, 1 - 1e-12));
    const spent = Math.min(wanted, this.fuel);
    if (spent <= 0) return 0;
    magnitude = Math.tanh(spent);
    const d = scaled(delta, magnitude / len(delta));
    const next = composeVelocities(this.beta, d);
    const speed = len(next);
    const capped = speed > MAX_SPEED ? scaled(next, MAX_SPEED / speed) : next;
    this.tOffset += this.now.t;
    this.tauOffset += this.now.tau;
    this.engine = this.launchFrom(this.now.position, capped);
    this.now = this.engine.sample(0);
    this.fuel -= spent;
    return spent;
  }

  /** Thrust along the unit vector `direction` (pilot's axes) with proper acceleration `accel` (c per M of the ship's time) for `dTau`. */
  thrust(direction: Vec3, accel: number, dTau: number): number {
    const n = len(direction);
    if (n < 1e-12 || !(accel > 0) || !(dTau > 0)) return 0;
    return this.burn(scaled(direction, Math.tanh(accel * dTau) / n));
  }

  /** Thrust against the velocity (towards rest relative to the local ZAMO) without overshooting; returns the rapidity spent. */
  brake(accel: number, dTau: number): number {
    const b = this.beta;
    const s = len(b);
    if (s < 1e-9) return 0;
    const step = Math.min(accel * dTau, Math.atanh(Math.min(s, 1 - 1e-12)));
    return this.burn(scaled(b, -Math.tanh(step) / s));
  }
}
