import type { Vec3 } from '../../camera/orbitMath';

/**
 * The pilot's attitude: an orthonormal basis (right, up, forward) in scene axes. Turning is done in the ship's own axes (yaw about
 * `up`, pitch about `right`, roll about `forward`), as in a flight simulator; the basis is kept orthonormal.
 */
export interface Basis {
  right: Vec3;
  up: Vec3;
  forward: Vec3;
}

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const scale = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const norm = (a: Vec3): Vec3 => {
  const n = Math.hypot(a.x, a.y, a.z);
  return n > 0 ? scale(a, 1 / n) : { x: 0, y: 0, z: -1 };
};

/** Rotate `v` about the unit axis `k` by `angle` (Rodrigues). */
export function rotateAbout(v: Vec3, k: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return add(add(scale(v, c), scale(cross(k, v), s)), scale(k, dot(k, v) * (1 - c)));
}

/** A basis that looks along `forward`, with `up` as close as possible to `upHint` (any perpendicular if they are parallel). */
export function lookBasis(forward: Vec3, upHint: Vec3 = { x: 0, y: 1, z: 0 }): Basis {
  const f = norm(forward);
  let right = cross(f, upHint);
  if (Math.hypot(right.x, right.y, right.z) < 1e-6) right = cross(f, Math.abs(f.x) < 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 });
  right = norm(right);
  return { right, up: cross(right, f), forward: f };
}

/** Re-orthonormalise (Gram–Schmidt on forward, then up); undoes the drift of many small rotations. */
export function orthonormalise(b: Basis): Basis {
  const forward = norm(b.forward);
  const up = norm(sub(b.up, scale(forward, dot(b.up, forward))));
  return { right: cross(forward, up), up, forward };
}

/** Turn by yaw (positive = to the right), pitch (positive = nose up) and roll (positive = clockwise seen from behind), radians, in the ship's own axes. */
export function turn(b: Basis, yaw: number, pitch: number, roll: number): Basis {
  let { right, up, forward } = b;
  if (yaw !== 0) {
    forward = rotateAbout(forward, up, -yaw);
    right = rotateAbout(right, up, -yaw);
  }
  if (pitch !== 0) {
    forward = rotateAbout(forward, right, pitch);
    up = rotateAbout(up, right, pitch);
  }
  if (roll !== 0) {
    right = rotateAbout(right, forward, -roll);
    up = rotateAbout(up, forward, -roll);
  }
  return orthonormalise({ right, up, forward });
}

/** Turn smoothly towards a wanted forward direction at most `maxAngle` radians; the up vector follows the shortest rotation. */
export function turnTowards(b: Basis, wanted: Vec3, maxAngle: number): Basis {
  const w = norm(wanted);
  const cosA = Math.max(-1, Math.min(1, dot(b.forward, w)));
  const angle = Math.acos(cosA);
  if (angle < 1e-9) return b;
  let axis = cross(b.forward, w);
  if (Math.hypot(axis.x, axis.y, axis.z) < 1e-9) axis = b.up; // exactly behind: turn about up
  axis = norm(axis);
  const step = Math.min(angle, maxAngle);
  return orthonormalise({ right: rotateAbout(b.right, axis, step), up: rotateAbout(b.up, axis, step), forward: rotateAbout(b.forward, axis, step) });
}

/**
 * Where a direction (scene axes, in the pilot's frame) appears on the screen: NDC x, y in [−1, 1] when it is in view, and whether it
 * is in front. `tanHalfFov` is the vertical half-angle's tangent, `aspect` = width / height.
 */
export function projectToScreen(dir: Vec3, b: Basis, tanHalfFov: number, aspect: number): { x: number; y: number; front: boolean } {
  const f = dot(dir, b.forward);
  const front = f > 1e-6;
  if (!front) return { x: 0, y: 0, front: false };
  return { x: dot(dir, b.right) / f / (aspect * tanHalfFov), y: dot(dir, b.up) / f / tanHalfFov, front: true };
}
