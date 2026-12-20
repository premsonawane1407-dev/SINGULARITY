/**
 * Null geodesics in Schwarzschild spacetime — the CPU (float64) reference for the GPU ray tracer.
 *
 * Units: G = c = 1 and lengths in M = GM/c² (decision P-01). The black hole sits at the origin,
 * the accretion disk lies in the plane y = 0 and the spin axis is +Y.
 *
 * ─ Method ───────────────────────────────────────────────────────────────────────────────────────
 * Every light ray stays in one plane through the origin, so it is described by the Binet equation
 *
 *     d²u/dφ² = −u + 3u²        with u = 1/r  (M = 1),
 *     (du/dφ)² = 1/b² − u²(1 − 2u)                      (first integral, b = impact parameter)
 *
 * where φ is the angle swept in that plane. The ray is traced *backwards* from the camera: φ starts
 * at 0 along the outward radial direction e1 and grows towards the tangential direction e2 of the
 * initial view ray, so the position is  x(φ) = (1/u)(cos φ · e1 + sin φ · e2).
 *
 * The same algorithm (constants, step rule, termination, disk-plane crossings) is written in GLSL in
 * src/rendering/shaders/blackhole.frag.glsl; the browser tests compare the two. Keep them in sync.
 *
 * ─ Initial conditions ───────────────────────────────────────────────────────────────────────────
 * The view direction is what a *static observer* at radius d measures (its local frame), so with ψ the
 * angle from the inward radial direction,  b = d sin ψ / √(1 − 2/d)  (Synge 1966), and
 * du/dφ = −u₀ √(1 − 2u₀) · (v·e1) / |v_⊥|.   (Outward rays have du/dφ < 0.)
 *
 * ─ Facts used ───────────────────────────────────────────────────────────────────────────────────
 *  • Captured if the ray reaches u = 1/2 (the horizon, r = 2).
 *  • Outside the photon sphere an outward photon always escapes, so once u < U_EXIT and du/dφ < 0
 *    the remaining path is weakly curved: extrapolate to infinity with the linear solution
 *    u ≈ C sin(φ∞ − φ),  φ∞ = φ + atan2(u, −u′).  The exit direction is the direction of x at φ∞.
 *  • The ray crosses the equatorial plane exactly at φ = φ_c + kπ, with φ_c = atan2(−e1.y, e2.y),
 *    independent of the orbit shape, so the integrator lands steps exactly on those angles.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Numerical settings shared with the shader (injected there as #defines). */
export const RAY_SETTINGS = {
  /** Largest step in φ, radians. RK4 with this step is accurate to ≲ 1e-6 rad for b ≥ 6 (see tests). */
  dphiMax: 0.05,
  /** A step may not change u by more than this fraction (protects nearly radial rays). */
  stepFraction: 0.25,
  /** Outward rays with u below this are extrapolated to infinity (r = 200 M). */
  uExit: 1 / 200,
  /** u = 1/2 is the event horizon. */
  uHorizon: 0.5,
} as const;

export interface RayInput {
  /** Observer position (M units); must satisfy |camPos| > 2. */
  camPos: Vec3;
  /** Unit direction of the view ray in the observer's local static frame. */
  dir: Vec3;
  diskInner: number;
  diskOuter: number;
  /** Step budget (the GPU uses its quality preset here). */
  maxSteps: number;
  /** Override of RAY_SETTINGS.uExit (tests use a smaller value to separate integrator error from extrapolation error). */
  uExit?: number;
  /** Override of RAY_SETTINGS.dphiMax (convergence tests). */
  dphiMax?: number;
}

export interface DiskCrossing {
  /** 0 = first plane crossing met along the ray (counting from the camera). */
  index: number;
  /** Radius at which the ray crosses the plane y = 0. */
  radius: number;
  /** Azimuth in the disk, atan2(z, x). */
  azimuth: number;
  /** Cartesian position of the crossing (y ≈ 0 up to rounding). */
  position: Vec3;
  /** True when the radius lies inside the disk annulus. */
  inDisk: boolean;
  /** Photon's angular momentum about +Y per unit energy at emission (sign: along the disk's rotation = +). */
  lambda: number;
}

export type RayStatus = 'captured' | 'escaped' | 'unresolved';

export interface RayResult {
  status: RayStatus;
  /** Direction at infinity (unit vector), set when escaped. */
  exitDir?: Vec3;
  /** Angle between the initial view direction and the exit direction, radians. */
  deflection?: number;
  crossings: DiskCrossing[];
  steps: number;
  /** Impact parameter b of the ray. */
  impactParameter: number;
}

const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const dot3 = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const len3 = (a: Vec3) => Math.sqrt(dot3(a, a));
const scale3 = (a: Vec3, s: number) => v(a.x * s, a.y * s, a.z * s);
const add3 = (a: Vec3, b: Vec3) => v(a.x + b.x, a.y + b.y, a.z + b.z);
const sub3 = (a: Vec3, b: Vec3) => v(a.x - b.x, a.y - b.y, a.z - b.z);
const cross3 = (a: Vec3, b: Vec3) => v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const norm3 = (a: Vec3) => scale3(a, 1 / len3(a));

/** One classical RK4 step of  u′ = w,  w′ = −u + 3u²  over an angle h. */
export function binetRk4(u: number, w: number, h: number): [number, number] {
  const f = (uu: number) => -uu + 3 * uu * uu;
  const k1u = w;
  const k1w = f(u);
  const k2u = w + 0.5 * h * k1w;
  const k2w = f(u + 0.5 * h * k1u);
  const k3u = w + 0.5 * h * k2w;
  const k3w = f(u + 0.5 * h * k2u);
  const k4u = w + h * k3w;
  const k4w = f(u + h * k3u);
  return [u + (h / 6) * (k1u + 2 * k2u + 2 * k3u + k4u), w + (h / 6) * (k1w + 2 * k2w + 2 * k3w + k4w)];
}

/** Any unit vector perpendicular to `a` (used only for exactly radial rays). */
function perpendicular(a: Vec3): Vec3 {
  const helper = Math.abs(a.y) < 0.99 ? v(0, 1, 0) : v(1, 0, 0);
  return norm3(cross3(a, helper));
}

export function traceRay(input: RayInput): RayResult {
  const { camPos, dir, diskInner, diskOuter, maxSteps } = input;
  const uExit = input.uExit ?? RAY_SETTINGS.uExit;
  const dphiMax = input.dphiMax ?? RAY_SETTINGS.dphiMax;
  const { stepFraction, uHorizon } = RAY_SETTINGS;

  const d = len3(camPos);
  if (!(d > 2)) throw new RangeError(`observer must be outside the horizon, got r = ${d}`);
  const e1 = scale3(camPos, 1 / d);
  const vr = dot3(dir, e1);
  const vperp = sub3(dir, scale3(e1, vr));
  const vt = len3(vperp);
  const e2 = vt > 1e-6 ? scale3(vperp, 1 / vt) : perpendicular(e1);
  const vtSafe = Math.max(vt, 1e-6);

  const u0 = 1 / d;
  const f0 = 1 - 2 * u0;
  const b = (d * vtSafe) / Math.sqrt(f0);
  const normal = cross3(e1, e2); // orbit-plane normal in the traced sense of rotation
  // The photon really travels opposite to the traced direction, so its angular momentum is −b·N.
  const lambda = -b * normal.y;

  let u = u0;
  let w = (-u0 * Math.sqrt(f0) * vr) / vtSafe;
  let phi = 0;

  // First crossing of the equatorial plane (y = 0): Y(φ) ∝ e1.y cos φ + e2.y sin φ.
  let nextCross = Math.atan2(-e1.y, e2.y);
  nextCross = nextCross - Math.PI * Math.floor(nextCross / Math.PI); // into [0, π)
  if (nextCross < 1e-7) nextCross += Math.PI; // camera lies in the plane: skip the crossing at the camera

  const crossings: DiskCrossing[] = [];
  let steps = 0;

  const finishEscaped = (): RayResult => {
    const phiInf = phi + Math.atan2(Math.max(u, 1e-12), -w);
    const exitDir = add3(scale3(e1, Math.cos(phiInf)), scale3(e2, Math.sin(phiInf)));
    const c = Math.min(1, Math.max(-1, dot3(exitDir, dir)));
    return { status: 'escaped', exitDir, deflection: Math.acos(c), crossings, steps, impactParameter: b };
  };

  while (steps < maxSteps) {
    if (w < 0 && u < uExit) return finishEscaped();
    if (u >= uHorizon) return { status: 'captured', crossings, steps, impactParameter: b };
    if (u <= 0) return finishEscaped();

    let h = Math.min(dphiMax, (stepFraction * u) / Math.max(Math.abs(w), 1e-12));
    const toCross = nextCross - phi;
    let landed = false;
    if (h >= toCross) {
      h = toCross;
      landed = true;
    }
    [u, w] = binetRk4(u, w, h);
    phi += h;
    steps += 1;

    if (landed) {
      phi = nextCross;
      nextCross += Math.PI;
      if (u > 0 && u < uHorizon) {
        const r = 1 / u;
        const pos = add3(scale3(e1, r * Math.cos(phi)), scale3(e2, r * Math.sin(phi)));
        crossings.push({
          index: crossings.length,
          radius: r,
          azimuth: Math.atan2(pos.z, pos.x),
          position: pos,
          inDisk: r >= diskInner && r <= diskOuter,
          lambda,
        });
      }
    }
  }
  return { status: 'unresolved', crossings, steps, impactParameter: b };
}
