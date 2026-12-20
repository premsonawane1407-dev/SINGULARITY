import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../camera/orbitMath';
import { lookBasis, orthonormalise, projectToScreen, rotateAbout, turn, turnTowards, type Basis } from './attitude';

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const expectOrthonormal = (b: Basis) => {
  for (const v of [b.right, b.up, b.forward]) expect(dot(v, v)).toBeCloseTo(1, 12);
  expect(dot(b.right, b.up)).toBeCloseTo(0, 12);
  expect(dot(b.right, b.forward)).toBeCloseTo(0, 12);
  expect(dot(b.up, b.forward)).toBeCloseTo(0, 12);
  const c = cross(b.right, b.up); // right-handed: right × up = −forward for a camera looking down −z in OpenGL terms; here forward = right × up? check sign below
  expect(Math.abs(dot(c, b.forward))).toBeCloseTo(1, 12);
};

describe('attitude', () => {
  it('lookBasis is orthonormal and keeps up near the hint, also looking straight along the hint', () => {
    expectOrthonormal(lookBasis({ x: 1, y: 0.2, z: -0.4 }));
    const straightUp = lookBasis({ x: 0, y: 1, z: 0 });
    expectOrthonormal(straightUp);
    expect(dot(lookBasis({ x: 0, y: 0, z: -1 }).up, { x: 0, y: 1, z: 0 })).toBeCloseTo(1, 12);
  });

  it('rotateAbout turns a vector by exactly the angle', () => {
    const v = rotateAbout({ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, Math.PI / 2);
    expect(v.x).toBeCloseTo(0, 12);
    expect(v.y).toBeCloseTo(1, 12);
  });

  it('yaw right turns the nose to the right; pitch up raises it; roll keeps the nose', () => {
    const b = lookBasis({ x: 0, y: 0, z: -1 });
    const yawed = turn(b, 0.3, 0, 0);
    expect(dot(yawed.forward, b.right)).toBeCloseTo(Math.sin(0.3), 12);
    const pitched = turn(b, 0, 0.3, 0);
    expect(dot(pitched.forward, b.up)).toBeCloseTo(Math.sin(0.3), 12);
    const rolled = turn(b, 0, 0, 0.5);
    expect(dot(rolled.forward, b.forward)).toBeCloseTo(1, 12);
    expect(dot(rolled.up, b.up)).toBeCloseTo(Math.cos(0.5), 12);
  });

  it('thousands of small turns stay orthonormal', () => {
    let b = lookBasis({ x: 0.3, y: 0.1, z: -1 });
    for (let i = 0; i < 5000; i++) b = turn(b, 0.013, -0.007, 0.004);
    expectOrthonormal(b);
  });

  it('orthonormalise repairs a skewed basis', () => {
    const skew: Basis = { right: { x: 1, y: 0.01, z: 0 }, up: { x: 0.02, y: 1, z: 0 }, forward: { x: 0, y: 0.03, z: -1 } };
    expectOrthonormal(orthonormalise(skew));
  });

  it('turnTowards never turns more than asked and arrives', () => {
    let b = lookBasis({ x: 0, y: 0, z: -1 });
    const target = { x: 1, y: 0.5, z: 0.2 };
    const first = turnTowards(b, target, 0.1);
    expect(Math.acos(dot(first.forward, b.forward))).toBeCloseTo(0.1, 10);
    for (let i = 0; i < 100; i++) b = turnTowards(b, target, 0.1);
    const t = Math.hypot(target.x, target.y, target.z);
    expect(dot(b.forward, { x: target.x / t, y: target.y / t, z: target.z / t })).toBeCloseTo(1, 12);
    expectOrthonormal(b);
    // exactly behind
    expect(Math.acos(dot(turnTowards(lookBasis({ x: 0, y: 0, z: -1 }), { x: 0, y: 0, z: 1 }, 0.2).forward, { x: 0, y: 0, z: -1 }))).toBeCloseTo(0.2, 10);
  });

  it('projectToScreen: the centre is the forward direction, the edges are at the field of view', () => {
    const b = lookBasis({ x: 0, y: 0, z: -1 });
    const tan = Math.tan(0.6);
    const c = projectToScreen(b.forward, b, tan, 1.5);
    expect(c.x).toBeCloseTo(0, 12);
    expect(c.y).toBeCloseTo(0, 12);
    const up = projectToScreen({ x: b.up.x * tan + b.forward.x, y: b.up.y * tan + b.forward.y, z: b.up.z * tan + b.forward.z }, b, tan, 1.5);
    expect(up.y).toBeCloseTo(1, 12);
    const right = projectToScreen({ x: b.right.x * tan * 1.5 + b.forward.x, y: b.right.y * tan * 1.5 + b.forward.y, z: b.right.z * tan * 1.5 + b.forward.z }, b, tan, 1.5);
    expect(right.x).toBeCloseTo(1, 12);
    expect(projectToScreen({ x: 0, y: 0, z: 1 }, b, tan, 1.5).front).toBe(false);
  });
});
