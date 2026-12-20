/**
 * Orbit-camera mathematics. Pure functions, no DOM and no three.js, so they are unit-testable.
 *
 * Frame: the black hole sits at the origin, the spin axis / disk normal is +Y.
 * The camera is on a sphere around the hole (spherical coordinates, polar angle measured from +Y)
 * and always looks at the hole. "Pan" does not move the camera: it shifts the image plane
 * (decision P-02), so the camera distance is always a true orbital radius.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface OrbitState {
  /** Distance from the black hole, in M units (GM/c²). */
  distance: number;
  /** Polar angle from the +Y spin axis, radians. 0 = face-on from above, π/2 = edge-on. */
  polar: number;
  /** Azimuth around the spin axis, radians. */
  azimuth: number;
  /** Image-plane shift in NDC units: where on screen the black hole appears (0,0 = centred). */
  shiftX: number;
  shiftY: number;
}

export interface OrbitLimits {
  minDistance: number;
  maxDistance: number;
  minPolar: number;
  maxPolar: number;
  maxShift: number;
}

export interface OrbitBasis {
  right: Vec3;
  up: Vec3;
  /** Unit vector from the camera to the black hole. */
  forward: Vec3;
}

export const TAU = Math.PI * 2;

export function orbitPosition(s: OrbitState): Vec3 {
  const sp = Math.sin(s.polar);
  return {
    x: s.distance * sp * Math.cos(s.azimuth),
    y: s.distance * Math.cos(s.polar),
    z: s.distance * sp * Math.sin(s.azimuth),
  };
}

/**
 * Right-handed camera basis (right × up = −forward). Built from the spherical unit vectors
 * (e_r, e_θ, e_φ) so it stays well defined at the poles, unlike a lookAt() with a fixed world-up:
 *   forward = −e_r,  up = −e_θ,  right = −e_φ.
 * Note the sign: with Y as the polar axis, (X, Y, Z) is an odd permutation of the textbook
 * (x, y, z) ordering, so (e_r, e_θ, e_φ) is *left*-handed here and right = −e_φ, not +e_φ.
 * (Caught by the handedness unit test; getting it wrong mirrors the whole image.)
 * Consequence: increasing the azimuth moves the camera towards screen-left.
 */
export function orbitBasis(s: OrbitState): OrbitBasis {
  const sp = Math.sin(s.polar);
  const cp = Math.cos(s.polar);
  const sa = Math.sin(s.azimuth);
  const ca = Math.cos(s.azimuth);
  return {
    forward: { x: -sp * ca, y: -cp, z: -sp * sa },
    up: { x: -cp * ca, y: sp, z: -cp * sa },
    right: { x: sa, y: 0, z: -ca },
  };
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function clampOrbit(s: OrbitState, limits: OrbitLimits): OrbitState {
  return {
    distance: clamp(s.distance, limits.minDistance, limits.maxDistance),
    polar: clamp(s.polar, limits.minPolar, limits.maxPolar),
    azimuth: wrapAngle(s.azimuth),
    shiftX: clamp(s.shiftX, -limits.maxShift, limits.maxShift),
    shiftY: clamp(s.shiftY, -limits.maxShift, limits.maxShift),
  };
}

/** Wrap an angle to (−π, π]. */
export function wrapAngle(a: number): number {
  const w = a - TAU * Math.floor((a + Math.PI) / TAU);
  return w === -Math.PI ? Math.PI : w;
}

/** Signed shortest angular difference b − a, in (−π, π]. */
export function angleDelta(a: number, b: number): number {
  return wrapAngle(b - a);
}

/**
 * Interpolate two orbit states. Distance is interpolated in log space (constant zoom rate),
 * azimuth along the shortest arc, the rest linearly.
 */
export function lerpOrbit(a: OrbitState, b: OrbitState, t: number): OrbitState {
  return {
    distance: Math.exp(Math.log(a.distance) + (Math.log(b.distance) - Math.log(a.distance)) * t),
    polar: a.polar + (b.polar - a.polar) * t,
    azimuth: wrapAngle(a.azimuth + angleDelta(a.azimuth, b.azimuth) * t),
    shiftX: a.shiftX + (b.shiftX - a.shiftX) * t,
    shiftY: a.shiftY + (b.shiftY - a.shiftY) * t,
  };
}

/** Multiplicative zoom: positive `amount` moves away. 1 unit ≈ 0.1 % per unit (wheel pixels). */
export function zoomDistance(distance: number, amount: number, limits: OrbitLimits): number {
  return clamp(distance * Math.exp(amount * 0.0012), limits.minDistance, limits.maxDistance);
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

/** Frame-rate independent exponential smoothing factor in [0, 1). */
export function smoothingFactor(dt: number, rate: number): number {
  return 1 - Math.exp(-Math.max(0, dt) * rate);
}

export function degToRad(d: number): number {
  return (d * Math.PI) / 180;
}

export function radToDeg(r: number): number {
  return (r * 180) / Math.PI;
}

export function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}
