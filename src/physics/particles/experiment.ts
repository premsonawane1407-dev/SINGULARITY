/**
 * The experiments: launching light, probes and stars near the black hole and following them (decisions P-23, P-24).
 *
 * This file is pure physics bookkeeping — no rendering, no DOM. It turns a `LaunchSpec` (what the launcher panel sets)
 * into bodies that follow either
 *   • the full model: timelike / null geodesics of Kerr spacetime (kerrParticle.ts), or
 *   • the simplified model: Newtonian motion in the Paczyński–Wiita potential (pseudoNewtonian.ts),
 * keeps their trails and readouts, and — for stars — breaks a star into a cloud of freely falling fragments when it crosses the
 * tidal radius. All bodies advance in the coordinate time t of a distant observer (the clock the disk rotates with).
 *
 * The equivalence principle makes every massive body follow the same geodesic whatever it is made of; "probe" and "star" differ
 * only in size (and therefore in what the tides do), "photon" is a null geodesic.
 */

import { iscoRadius, outerHorizonRadius, photonOrbitRadius, zamoFrame } from '../calculations/Kerr';
import type { Vec3 } from '../geodesics/schwarzschildRay';
import { sphericalTriad } from '../geodesics/kerrRay';
import {
  KerrParticle,
  PARTICLE_SETTINGS,
  circularSpeed,
  directionFromHeading,
  launchParticle,
  localMotion,
  type ParticleKind,
  type ParticleStatus,
} from './kerrParticle';
import { PW_RADIUS, PseudoNewtonianParticle, createPseudoNewtonian, pwCircularSpeed } from './pseudoNewtonian';
import { SOLAR_RADIUS_M, kerrTidal, starRadiusInM, tidalAccelerationInG, tidalRadius } from './tidal';

export type ObjectKind = 'photon' | 'probe' | 'star';
export type ExperimentModel = 'geodesic' | 'simplified';

export interface LaunchSpec {
  kind: ObjectKind;
  model: ExperimentModel;
  /** Launch distance from the hole, M. */
  radius: number;
  /** Degrees above (+) or below (−) the equatorial plane of the disk, as seen from the hole. */
  latitude: number;
  /** Degrees of azimuth around the spin axis (scene axes; 0 = +X). */
  phase: number;
  /** Matter: speed as a multiple of the local circular-orbit speed (0 = dropped from rest). Photons ignore it. */
  speed: number;
  /** Degrees. 0 = along the disk's sense of rotation, 90 = straight outward, −90 = straight inward, 180 = against the rotation. */
  heading: number;
  /** Degrees out of the local horizontal plane, positive toward the north pole (+Y). */
  tilt: number;
}

export const DEFAULT_LAUNCH: LaunchSpec = { kind: 'probe', model: 'geodesic', radius: 14, latitude: 0, phase: 0, speed: 1, heading: 0, tilt: 0 };

export const EXPERIMENT_LIMITS = {
  radius: { max: 60, step: 0.05 },
  latitude: { min: -80, max: 80, step: 1 },
  phase: { min: 0, max: 360, step: 1 },
  speed: { min: 0, max: 2, step: 0.01 },
  heading: { min: -180, max: 180, step: 1 },
  tilt: { min: -90, max: 90, step: 1 },
  starRadiusSolar: { min: 0.1, max: 30, step: 0.1 },
  maxBodies: 12,
  fragments: 48,
} as const;

/** The world the experiment lives in. */
export interface ExperimentWorld {
  /** Spin a/M of the hole. */
  spin: number;
  /** Mass of the hole in solar masses (sets the physical size of M and so of a star and of the tidal forces). */
  massSolar: number;
  /** Radius of the star in solar radii (mass fixed at 1 M☉). */
  starRadiusSolar: number;
}

export const STAR_MASS_SOLAR = 1;

/** Smallest launch radius: just outside the horizon (full model), or outside the singular radius 2 M of the potential (simplified). */
export function minLaunchRadius(model: ExperimentModel, spin: number): number {
  return model === 'simplified' ? PW_RADIUS + 0.1 : outerHorizonRadius(spin) + PARTICLE_SETTINGS.horizonMargin + 0.001;
}

/** Speed reference: the circular-orbit speed in the chosen model (ZAMO frame for the full model; v/c for the simplified one). */
export function referenceSpeed(r: number, spin: number, model: ExperimentModel): number {
  if (model === 'simplified') return Math.min(pwCircularSpeed(r), 2);
  const v = circularSpeed(r, spin);
  return Number.isFinite(v) ? v : 0.9; // inside the photon orbit there is no circular orbit: use 0.9 c as the unit instead
}

/**
 * Impact parameter b = L/E of the equatorial photon orbit that co-rotates with the hole (the edge of the shadow on its flattened side):
 * 3√3 M for a = 0, smaller for a > 0. Light with a smaller b (and the same sense of rotation) is captured, with a larger b it is deflected.
 */
export function criticalImpactParameter(a: number): number {
  if (Math.abs(a) < 1e-9) return 3 * Math.sqrt(3);
  const r = photonOrbitRadius(a);
  return -(r * r * r - 3 * r * r + a * a * r + a * a) / (a * (r - 1));
}

/**
 * Heading (degrees, see LaunchSpec.heading) of a photon launched from radius r in the equatorial plane, moving inward, that has the
 * impact parameter b = L/E, or NaN if no such ray exists at that radius. From L = ϖ n_φ, E = α + ω L: n_φ = bα / (ϖ(1 − bω)).
 */
export function headingForImpactParameter(b: number, r: number, spin: number): number {
  const z = zamoFrame(r, 0, spin);
  const nPhi = (b * z.alpha) / (z.varpi * (1 - b * z.omega));
  if (!(Math.abs(nPhi) <= 1)) return Number.NaN;
  return (-Math.acos(nPhi) * 180) / Math.PI;
}

export function launchPosition(spec: LaunchSpec): Vec3 {
  const lat = (spec.latitude * Math.PI) / 180;
  const az = (spec.phase * Math.PI) / 180;
  return { x: spec.radius * Math.cos(lat) * Math.cos(az), y: spec.radius * Math.sin(lat), z: spec.radius * Math.cos(lat) * Math.sin(az) };
}

// ── common view of a body ────────────────────────────────────────────────────────────────────────

export interface BodyPoint {
  t: number;
  r: number;
  position: Vec3;
  /** Speed relative to the local frame (c = 1). */
  speed: number;
  /** Proper time of the body; NaN when the model has none (simplified; photons). */
  tau: number;
  /** Rate of the body's clock relative to the distant clock, dτ/dt; NaN when not defined. */
  clockRate: number;
  status: ParticleStatus;
}

export interface BodyEngine {
  readonly model: ExperimentModel;
  readonly kind: ParticleKind;
  readonly status: ParticleStatus;
  readonly rMin: number;
  readonly rMax: number;
  readonly turns: number;
  /** Specific energy at infinity (1 = marginally unbound for matter): full model E; simplified ½v² + Φ + 1 (so that 1 is the threshold). */
  readonly energy: number;
  readonly time: number;
  advanceTo(t: number): void;
  sample(t: number): BodyPoint;
}

class GeodesicBody implements BodyEngine {
  readonly model = 'geodesic' as const;
  constructor(readonly engine: KerrParticle) {}
  get kind() {
    return this.engine.kind;
  }
  get status() {
    return this.engine.status;
  }
  get rMin() {
    return this.engine.rMin;
  }
  get rMax() {
    return this.engine.rMax;
  }
  get turns() {
    return this.engine.turns;
  }
  get energy() {
    return this.engine.constants.E;
  }
  get time() {
    return this.engine.state.t;
  }
  advanceTo(t: number) {
    this.engine.advanceTo(t);
  }
  sample(t: number): BodyPoint {
    const s = this.engine.sample(t);
    if (this.engine.kind === 'photon') return { t: s.t, r: s.r, position: s.position, speed: 1, tau: Number.NaN, clockRate: Number.NaN, status: s.status };
    const m = localMotion(s.state, this.engine.constants);
    return { t: s.t, r: s.r, position: s.position, speed: m.speed, tau: s.tau, clockRate: 1 / m.timeDilation, status: s.status };
  }
}

class SimplifiedBody implements BodyEngine {
  readonly model = 'simplified' as const;
  constructor(readonly engine: PseudoNewtonianParticle) {}
  get kind() {
    return this.engine.kind;
  }
  get status() {
    return this.engine.status;
  }
  get rMin() {
    return this.engine.rMin;
  }
  get rMax() {
    return this.engine.rMax;
  }
  get turns() {
    return this.engine.turns;
  }
  get energy() {
    return 1 + this.engine.energy;
  }
  get time() {
    return this.engine.state.t;
  }
  advanceTo(t: number) {
    this.engine.advanceTo(t);
  }
  sample(t: number): BodyPoint {
    const s = this.engine.sample(t);
    return { t: s.t, r: s.r, position: s.position, speed: s.speed, tau: Number.NaN, clockRate: Number.NaN, status: s.status };
  }
}

// ── launching ───────────────────────────────────────────────────────────────────────────────────

interface Rng {
  (): number;
}
function makeRng(seed: number): Rng {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Build the engine for a spec at coordinate time `t0`. Throws RangeError for an impossible launch (inside the horizon). */
export function createBodyEngine(spec: LaunchSpec, world: ExperimentWorld, t0: number): BodyEngine {
  const minimum = minLaunchRadius(spec.model, world.spin);
  if (!(spec.radius >= minimum)) {
    // a message for the person at the panel, not for a stack trace
    throw new RangeError(
      spec.model === 'simplified'
        ? `The simplified model has no space inside r = 2 M (this launch is at ${spec.radius.toFixed(2)} M). Use the full geodesic model, or start farther out.`
        : `That is inside the black hole's horizon (r = ${outerHorizonRadius(world.spin).toFixed(2)} M at spin ${world.spin.toFixed(2)}): start at ${minimum.toFixed(2)} M or farther out.`,
    );
  }
  const position = launchPosition(spec);
  const matter = spec.kind !== 'photon';
  const kind: ParticleKind = matter ? 'massive' : 'photon';
  const headingRad = (spec.heading * Math.PI) / 180;
  const tiltRad = (spec.tilt * Math.PI) / 180;
  if (spec.model === 'simplified') {
    // direction in scene axes from the same heading/tilt convention, with the (spherical) PW potential's own triad
    const direction = directionFromHeading(position, headingRad, tiltRad);
    const speed = matter ? spec.speed * referenceSpeed(spec.radius, world.spin, 'simplified') : 1;
    const p = createPseudoNewtonian({ position, direction, speed, kind });
    p.state.t = t0;
    return new SimplifiedBody(p);
  }
  const direction = directionFromHeading(position, headingRad, tiltRad);
  const speed = matter ? Math.min(0.999, spec.speed * referenceSpeed(spec.radius, world.spin, 'geodesic')) : 1;
  const launch = launchParticle({ a: world.spin, kind, position, direction, speed });
  launch.state = { ...launch.state, t: t0 };
  return new GeodesicBody(new KerrParticle(launch, kind));
}

// ── bodies, trails, fragments ─────────────────────────────────────────────────────────────────────

export const TRAIL_SPACING = 0.5; // M of coordinate time between trail points
export const TRAIL_POINTS = 480;

export interface Trail {
  /** xyz triples, oldest first (a ring buffer unrolled by `positions()`). */
  count: number;
  head: number;
  data: Float32Array;
  lastT: number;
}

function newTrail(): Trail {
  return { count: 0, head: 0, data: new Float32Array(TRAIL_POINTS * 3), lastT: -Infinity };
}

function pushTrail(tr: Trail, p: Vec3, t: number): void {
  tr.data[tr.head * 3] = p.x;
  tr.data[tr.head * 3 + 1] = p.y;
  tr.data[tr.head * 3 + 2] = p.z;
  tr.head = (tr.head + 1) % TRAIL_POINTS;
  tr.count = Math.min(tr.count + 1, TRAIL_POINTS);
  tr.lastT = t;
}

/** The trail points oldest → newest. */
export function trailPositions(tr: Trail): Vec3[] {
  const out: Vec3[] = [];
  const start = (tr.head - tr.count + TRAIL_POINTS) % TRAIL_POINTS;
  for (let i = 0; i < tr.count; i++) {
    const k = (start + i) % TRAIL_POINTS;
    out.push({ x: tr.data[k * 3]!, y: tr.data[k * 3 + 1]!, z: tr.data[k * 3 + 2]! });
  }
  return out;
}

export interface Fragment {
  engine: BodyEngine;
  point: BodyPoint;
}

export interface Body {
  id: number;
  spec: LaunchSpec;
  /** Coordinate time of the launch. */
  launchTime: number;
  engine: BodyEngine;
  trail: Trail;
  /** Latest sample of the main body. */
  point: BodyPoint;
  /** Stars only: set when the tidal radius was crossed; the fragments carry the star from then on. */
  disruptedAt: number | null;
  fragments: Fragment[];
  /** Coordinate time at which the body was captured or escaped (for the fade-out), else null. */
  endedAt: number | null;
  /** Largest and smallest extent seen across the fragment cloud (M), for the stretching readout. */
  cloudExtent: number;
  /** Closest approach so far for the whole body (the star, then its fragments). */
  rMin: number;
  /** The tidal readout, matter only; stretch/squeeze in M⁻², and the same in g across 2 m for human scale. */
  tidal: { stretch: number; squeeze: number; gHuman: number; gStar: number } | null;
}

export class Experiment {
  bodies: Body[] = [];
  /** Coordinate time reached. */
  time = 0;
  world: ExperimentWorld;
  private nextId = 1;
  /** Whether the body list changed in a way the renderer must redraw. */
  version = 0;

  constructor(world: ExperimentWorld) {
    this.world = { ...world };
  }

  get tidalRadiusM(): number {
    return tidalRadius(this.world.massSolar, STAR_MASS_SOLAR, this.world.starRadiusSolar);
  }

  get starRadiusM(): number {
    return starRadiusInM(this.world.massSolar, this.world.starRadiusSolar);
  }

  /** Launch a body now. Returns it, or throws RangeError if the spec is impossible. */
  launch(spec: LaunchSpec): Body {
    if (this.bodies.length >= EXPERIMENT_LIMITS.maxBodies) this.bodies.shift();
    const engine = createBodyEngine(spec, this.world, this.time);
    const point = engine.sample(this.time);
    const body: Body = {
      id: this.nextId++,
      spec: { ...spec },
      launchTime: this.time,
      engine,
      trail: newTrail(),
      point,
      disruptedAt: null,
      fragments: [],
      endedAt: null,
      cloudExtent: 0,
      rMin: point.r,
      tidal: null,
    };
    pushTrail(body.trail, point.position, this.time);
    this.bodies.push(body);
    this.version += 1;
    return body;
  }

  clear(): void {
    this.bodies = [];
    this.version += 1;
  }

  /**
   * The black hole or the star changed. A new spin or mass is another spacetime: every body goes. A new star radius only concerns
   * stars (it sets their tidal radius and fragments): light and probes keep flying.
   */
  setWorld(world: ExperimentWorld): void {
    const holeChanged = world.spin !== this.world.spin || world.massSolar !== this.world.massSolar;
    const starChanged = world.starRadiusSolar !== this.world.starRadiusSolar;
    this.world = { ...world };
    if (holeChanged) {
      if (this.bodies.length > 0) this.clear();
    } else if (starChanged && this.bodies.some((b) => b.spec.kind === 'star')) {
      this.bodies = this.bodies.filter((b) => b.spec.kind !== 'star');
      this.version += 1;
    }
  }

  /** Move to coordinate time `t`. Going backwards replays every body from its launch (the engines only run forward). */
  advanceTo(t: number): void {
    if (t < this.time - 1e-9) {
      this.rewindTo(t);
      return;
    }
    this.time = t;
    for (const b of this.bodies) this.stepBody(b, t);
  }

  private rewindTo(t: number): void {
    const keep = this.bodies;
    this.bodies = [];
    this.time = t;
    for (const b of keep) {
      if (b.launchTime > t) continue; // launched in the future of the new time: drop it
      this.time = b.launchTime;
      const nb = this.launch(b.spec);
      nb.id = b.id;
    }
    this.time = t;
    for (const b of this.bodies) this.stepBody(b, t);
    this.version += 1;
  }

  private stepBody(b: Body, t: number): void {
    // Advance in chunks of at most 2 M of coordinate time, so that a star is caught the moment it crosses the tidal radius even
    // when the caller jumps far ahead (the tests, a scrubbed clock): the fragments are launched from that moment, not from the end.
    let tt = Math.max(b.engine.time, b.launchTime);
    if (b.disruptedAt === null) {
      while (b.disruptedAt === null && tt < t) {
        tt = Math.min(tt + 2, t);
        b.engine.advanceTo(tt);
        this.recordBody(b, tt);
        if (b.spec.kind === 'star' && b.engine.status === 'flying' && b.point.r < this.tidalRadiusM && b.point.r > outerHorizonRadius(this.world.spin) + 0.05) this.disrupt(b, tt);
        if (b.engine.status !== 'flying') break;
      }
      if (b.disruptedAt === null) {
        b.engine.advanceTo(t);
        this.recordBody(b, t);
        if (b.engine.status !== 'flying' && b.endedAt === null) b.endedAt = t;
      }
    }
    if (b.disruptedAt !== null) this.stepFragments(b, t);
  }

  private recordBody(b: Body, t: number): void {
    b.point = b.engine.sample(t);
    b.rMin = Math.min(b.rMin, b.engine.rMin);
    // trail: every TRAIL_SPACING of coordinate time, filled in by sampling at the grid times inside the last step
    while (b.trail.lastT + TRAIL_SPACING <= Math.min(t, b.engine.time)) {
      const tg = b.trail.lastT + TRAIL_SPACING;
      pushTrail(b.trail, b.engine.sample(tg).position, tg);
    }
    this.tideReadout(b);
  }

  private tideReadout(b: Body): void {
    if (b.spec.kind === 'photon') return;
    if (b.engine.model === 'geodesic') {
      const g = b.engine as GeodesicBody;
      if (g.status === 'captured') return;
      const tide = kerrTidal(g.engine.state, g.engine.constants);
      b.tidal = {
        stretch: tide.stretch,
        squeeze: tide.squeeze,
        gHuman: tidalAccelerationInG(tide.stretch, this.world.massSolar, 2),
        gStar: tidalAccelerationInG(tide.stretch, this.world.massSolar, 2 * this.world.starRadiusSolar * SOLAR_RADIUS_M),
      };
    } else {
      // Newtonian tide in the PW potential: radial stretch 2|Φ″|-ish: λ = −Φ″(r) with Φ = −1/(r−2): Φ″ = −2/(r−2)³ ⇒ stretch 2/(r−2)³
      const x = Math.max(b.point.r - PW_RADIUS, 1e-3);
      const stretch = 2 / (x * x * x);
      b.tidal = {
        stretch,
        squeeze: 1 / (x * x * x),
        gHuman: tidalAccelerationInG(stretch, this.world.massSolar, 2),
        gStar: tidalAccelerationInG(stretch, this.world.massSolar, 2 * this.world.starRadiusSolar * SOLAR_RADIUS_M),
      };
    }
  }

  /** The star crosses the tidal radius: replace it by freely falling fragments (pressureless, no self-gravity: a labelled model). */
  private disrupt(b: Body, t: number): void {
    const rng = makeRng(b.id * 7919 + 13);
    const R = Math.max(this.starRadiusM, 1e-4);
    const centre = b.engine.sample(t);
    // velocity in the local frame at the centre: full model → ZAMO components; simplified → Cartesian velocity
    let direction: Vec3;
    let speed: number;
    const geo = b.engine.model === 'geodesic' ? (b.engine as GeodesicBody) : null;
    if (geo) {
      const m = localMotion(geo.engine.sample(t).state, geo.engine.constants);
      const tri = sphericalTriad(centre.position);
      direction = {
        x: m.radial * tri.r.x + m.polar * tri.theta.x + m.azimuthal * tri.phi.x,
        y: m.radial * tri.r.y + m.polar * tri.theta.y + m.azimuthal * tri.phi.y,
        z: m.radial * tri.r.z + m.polar * tri.theta.z + m.azimuthal * tri.phi.z,
      };
      speed = Math.min(0.999, m.speed);
    } else {
      const pw = (b.engine as SimplifiedBody).engine.sample(t);
      direction = pw.velocity;
      speed = pw.speed;
    }
    const frags: Fragment[] = [];
    for (let i = 0; i < EXPERIMENT_LIMITS.fragments; i++) {
      // a point uniformly inside a ball of radius R (rejection sampling), the first one at the centre
      let o: Vec3 = { x: 0, y: 0, z: 0 };
      if (i > 0) {
        for (let k = 0; k < 20; k++) {
          o = { x: (rng() * 2 - 1) * R, y: (rng() * 2 - 1) * R, z: (rng() * 2 - 1) * R };
          if (Math.hypot(o.x, o.y, o.z) <= R) break;
        }
      }
      const p = { x: centre.position.x + o.x, y: centre.position.y + o.y, z: centre.position.z + o.z };
      const r = Math.hypot(p.x, p.y, p.z);
      if (r <= outerHorizonRadius(this.world.spin) + 0.02) continue;
      let engine: BodyEngine;
      if (geo) {
        const launch = launchParticle({ a: this.world.spin, kind: 'massive', position: p, direction, speed });
        launch.state = { ...launch.state, t };
        engine = new GeodesicBody(new KerrParticle(launch, 'massive'));
      } else {
        const pw = createPseudoNewtonian({ position: p, direction, speed, kind: 'massive' });
        pw.state.t = t;
        engine = new SimplifiedBody(pw);
      }
      frags.push({ engine, point: engine.sample(t) });
    }
    b.fragments = frags;
    b.disruptedAt = t;
    this.version += 1;
    this.stepFragments(b, t);
  }

  private stepFragments(b: Body, t: number): void {
    let alive = 0;
    let rMin = b.rMin;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const f of b.fragments) {
      f.engine.advanceTo(t);
      f.point = f.engine.sample(t);
      rMin = Math.min(rMin, f.engine.rMin);
      if (f.engine.status === 'flying') {
        alive += 1;
        cx += f.point.position.x;
        cy += f.point.position.y;
        cz += f.point.position.z;
      }
    }
    b.rMin = rMin;
    if (alive > 0) {
      cx /= alive;
      cy /= alive;
      cz /= alive;
      // extent: the largest distance of a fragment from the centroid of the survivors
      let ext = 0;
      for (const f of b.fragments) {
        if (f.engine.status !== 'flying') continue;
        ext = Math.max(ext, Math.hypot(f.point.position.x - cx, f.point.position.y - cy, f.point.position.z - cz));
      }
      b.cloudExtent = ext;
      b.point = { ...b.point, position: { x: cx, y: cy, z: cz }, r: Math.hypot(cx, cy, cz), status: 'flying' };
      while (b.trail.lastT + TRAIL_SPACING <= t) pushTrail(b.trail, { x: cx, y: cy, z: cz }, b.trail.lastT + TRAIL_SPACING);
    } else {
      b.point = { ...b.point, status: b.fragments.every((f) => f.engine.status === 'captured') ? 'captured' : 'escaped' };
      if (b.endedAt === null) b.endedAt = t;
    }
  }
}

// ── presets ─────────────────────────────────────────────────────────────────────────────────────

export interface ExperimentPreset {
  id: string;
  label: string;
  /** One line: what to look for. */
  note: string;
  spec: (world: ExperimentWorld) => LaunchSpec;
}

const rIsco = (a: number) => iscoRadius(a);

export const EXPERIMENT_PRESETS: readonly ExperimentPreset[] = [
  {
    id: 'circular',
    label: 'Circular orbit',
    note: 'A probe on a circular orbit, prograde, outside the ISCO: stays on its ring.',
    spec: (w) => ({ ...DEFAULT_LAUNCH, kind: 'probe', radius: Math.max(10, rIsco(w.spin) + 4), speed: 1 }),
  },
  {
    id: 'eccentric',
    label: 'Eccentric orbit',
    note: 'Below circular speed: falls inward, swings round the hole and precesses.',
    spec: () => ({ ...DEFAULT_LAUNCH, kind: 'probe', radius: 24, speed: 0.78 }),
  },
  {
    id: 'plunge',
    label: 'ISCO plunge',
    note: 'Just inside the last stable orbit: spirals in and is swallowed.',
    spec: (w) => ({ ...DEFAULT_LAUNCH, kind: 'probe', radius: rIsco(w.spin) * 0.9 + 0.1, speed: 0.92 }),
  },
  {
    id: 'drop',
    label: 'Drop from rest',
    note: 'Released at rest: falls straight in. Far observers never see it cross the horizon.',
    spec: () => ({ ...DEFAULT_LAUNCH, kind: 'probe', radius: 14, speed: 0 }),
  },
  {
    id: 'flyby',
    label: 'Fast flyby',
    note: 'Above escape speed: bent by the hole, then leaves.',
    spec: () => ({ ...DEFAULT_LAUNCH, kind: 'probe', radius: 30, speed: 1.9, heading: -150, tilt: 0 }),
  },
  {
    id: 'photon-sphere',
    label: 'Photon sphere',
    note: 'Light launched on the unstable circular light orbit, 0.01° inward of exact: circles a turn or two, then falls in.',
    // Exactly on the orbit, exact arithmetic would keep the photon there forever; a real one is never exactly on it. The offset is the perturbation.
    spec: (w) => ({ ...DEFAULT_LAUNCH, kind: 'photon', radius: photonOrbitRadius(w.spin), heading: -0.01, speed: 1 }),
  },
  {
    id: 'light-bending',
    label: 'Bent light',
    note: 'A light ray aimed 6 % outside the shadow edge: strongly deflected, escapes.',
    spec: (w) => ({ ...DEFAULT_LAUNCH, kind: 'photon', radius: 30, heading: headingForImpactParameter(1.06 * criticalImpactParameter(w.spin), 30, w.spin), speed: 1 }),
  },
  {
    id: 'light-capture',
    label: 'Light swallowed',
    note: 'The same aim, 6 % inside the shadow edge: captured.',
    spec: (w) => ({ ...DEFAULT_LAUNCH, kind: 'photon', radius: 30, heading: headingForImpactParameter(0.94 * criticalImpactParameter(w.spin), 30, w.spin), speed: 1 }),
  },
  {
    id: 'tidal',
    label: 'Star torn apart',
    note: 'A Sun-like star plunges past the tidal radius: the fragments stretch into a stream.',
    spec: () => ({ ...DEFAULT_LAUNCH, kind: 'star', radius: 40, speed: 0.72 }),
  },
] as const;

// ── readouts ────────────────────────────────────────────────────────────────────────────────────

export interface BodyReadout {
  id: number;
  kind: ObjectKind;
  model: ExperimentModel;
  status: ParticleStatus | 'disrupted';
  r: number;
  speed: number;
  clockRate: number;
  tau: number;
  rMin: number;
  turns: number;
  bound: boolean | null;
  tidalG: number | null;
  fragmentsAlive: number | null;
}

export function readoutOf(b: Body): BodyReadout {
  const disrupted = b.disruptedAt !== null;
  const frags = b.fragments.filter((f) => f.engine.status === 'flying').length;
  return {
    id: b.id,
    kind: b.spec.kind,
    model: b.spec.model,
    status: disrupted && frags > 0 ? 'disrupted' : disrupted ? b.point.status : b.point.status,
    r: b.point.r,
    speed: b.point.speed,
    clockRate: b.point.clockRate,
    tau: b.point.tau,
    rMin: b.rMin,
    turns: b.engine.turns,
    bound: b.spec.kind === 'photon' ? null : b.engine.energy < 1 - PARTICLE_SETTINGS.unboundTolerance,
    tidalG: b.tidal ? b.tidal.gHuman : null,
    fragmentsAlive: disrupted ? frags : null,
  };
}
