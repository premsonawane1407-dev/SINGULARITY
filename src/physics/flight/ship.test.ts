import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../camera/orbitMath';
import { circularSpeed, createParticle, directionFromHeading } from '../particles/kerrParticle';
import { Ship, HORIZON_CONTACT } from './ship';

const len = (a: Vec3) => Math.hypot(a.x, a.y, a.z);
const at = (r: number, polarDeg = 90, azimuthDeg = 30): Vec3 => {
  const p = (polarDeg * Math.PI) / 180;
  const a = (azimuthDeg * Math.PI) / 180;
  return { x: r * Math.sin(p) * Math.cos(a), y: r * Math.cos(p), z: r * Math.sin(p) * Math.sin(a) };
};
const scale = (v: Vec3, s: number): Vec3 => ({ x: v.x * s, y: v.y * s, z: v.z * s });

describe('the ship is a geodesic particle that the pilot can push', () => {
  it('starts with the velocity it was given (read back through the same triad)', () => {
    for (const spin of [0, 0.9, -0.6]) {
      const pos = at(12, 70, 200);
      const dir = directionFromHeading(pos, 0.7, 0.3);
      const ship = new Ship({ spin, fuel: 2 }, { position: pos, beta: scale(dir, 0.43) });
      const b = ship.beta;
      expect(b.x).toBeCloseTo(0.43 * dir.x, 9);
      expect(b.y).toBeCloseTo(0.43 * dir.y, 9);
      expect(b.z).toBeCloseTo(0.43 * dir.z, 9);
      expect(ship.speed).toBeCloseTo(0.43, 9);
    }
  });

  it('with the engine off it follows the particle engine exactly (a circular orbit stays circular, clocks agree)', () => {
    const spin = 0.5;
    const r = 10;
    const pos = at(r);
    const dir = directionFromHeading(pos, 0, 0);
    const v = circularSpeed(r, spin);
    const ship = new Ship({ spin, fuel: 1 }, { position: pos, beta: scale(dir, v) });
    const ref = createParticle({ a: spin, kind: 'massive', position: pos, direction: dir, speed: v });
    for (const T of [10, 40, 123.4]) {
      ship.advanceTo(T);
      ref.advanceTo(T);
      const s = ref.sample(T);
      expect(len({ x: ship.position.x - s.position.x, y: ship.position.y - s.position.y, z: ship.position.z - s.position.z })).toBeLessThan(1e-9);
      expect(ship.tau).toBeCloseTo(s.tau, 9);
      expect(ship.t).toBeCloseTo(T, 9);
    }
    expect(Math.abs(ship.r - r)).toBeLessThan(1e-6); // circular
  });

  it('a burn of zero changes nothing; a burn is exactly the velocity addition and costs its rapidity', () => {
    const spin = 0;
    const pos = at(20);
    const ship = new Ship({ spin, fuel: 3 }, { position: pos, beta: scale(directionFromHeading(pos, 0, 0), 0.2) });
    ship.advanceTo(5);
    const before = { r: ship.r, speed: ship.speed, tau: ship.tau, t: ship.t, e: ship.energy };
    expect(ship.burn({ x: 0, y: 0, z: 0 })).toBe(0);
    expect(ship.r).toBeCloseTo(before.r, 12);
    expect(ship.speed).toBeCloseTo(before.speed, 12);
    // push along the direction of motion by 0.3 c in the pilot's frame: speeds add as (v + u)/(1 + vu); rapidities add
    const b = ship.beta;
    const dir = scale(b, 1 / len(b));
    const spent = ship.burn(scale(dir, 0.3));
    expect(spent).toBeCloseTo(Math.atanh(0.3), 12);
    expect(ship.speed).toBeCloseTo((before.speed + 0.3) / (1 + before.speed * 0.3), 9);
    expect(Math.atanh(ship.speed)).toBeCloseTo(Math.atanh(before.speed) + Math.atanh(0.3), 9);
    expect(ship.fuel).toBeCloseTo(3 - Math.atanh(0.3), 12);
    // position and both clocks are continuous across the burn
    expect(ship.r).toBeCloseTo(before.r, 12);
    expect(ship.tau).toBeCloseTo(before.tau, 12);
    expect(ship.t).toBeCloseTo(before.t, 12);
    expect(ship.energy).toBeGreaterThan(before.e); // pushing forward adds energy
  });

  it('many small burns equal one big one (continuous thrust = a sequence of burns)', () => {
    const pos = at(30);
    const start = { position: pos, beta: { x: 0, y: 0, z: 0 } };
    const one = new Ship({ spin: 0.3, fuel: 5 }, start);
    const many = new Ship({ spin: 0.3, fuel: 5 }, start);
    const dir = directionFromHeading(pos, 0.4, 0.1);
    one.burn(scale(dir, Math.tanh(0.6)));
    for (let i = 0; i < 60; i++) many.thrust(dir, 0.1, 0.1); // 60 × 0.01 = 0.6
    expect(many.speed).toBeCloseTo(one.speed, 9);
    expect(many.fuel).toBeCloseTo(one.fuel, 9);
    // the velocity of the second ship points the same way
    const a = one.beta;
    const b = many.beta;
    expect(a.x / len(a)).toBeCloseTo(b.x / len(b), 8);
    expect(a.y / len(a)).toBeCloseTo(b.y / len(b), 8);
    expect(a.z / len(a)).toBeCloseTo(b.z / len(b), 8);
  });

  it('the tank limits the burn; an empty ship cannot push', () => {
    const pos = at(30);
    const ship = new Ship({ spin: 0, fuel: 0.2 }, { position: pos, beta: { x: 0, y: 0, z: 0 } });
    const dir = directionFromHeading(pos, 0, 0);
    expect(ship.burn(scale(dir, 0.9))).toBeCloseTo(0.2, 12);
    expect(ship.fuel).toBeCloseTo(0, 12);
    // (a ship launched "at rest" keeps |L| ≥ 1e-6, the engine's floor against the axis singularity: 3·10⁻⁸ of a speed at 30 M)
    expect(ship.speed).toBeCloseTo(Math.tanh(0.2), 6);
    const speed = ship.speed;
    expect(ship.burn(scale(dir, 0.5))).toBe(0);
    expect(ship.speed).toBeCloseTo(speed, 12);
  });

  it('braking brings the ship to rest relative to the local frame and never overshoots', () => {
    const pos = at(25, 80, 10);
    const ship = new Ship({ spin: 0.9, fuel: 4 }, { position: pos, beta: scale(directionFromHeading(pos, 1.0, -0.3), 0.55) });
    let spent = 0;
    for (let i = 0; i < 400 && ship.speed > 1e-7; i++) spent += ship.brake(0.05, 0.05);
    expect(ship.speed).toBeLessThan(1e-6); // not exactly 0: the engine floors |L| at 1e-6
    expect(spent).toBeCloseTo(Math.atanh(0.55), 6);
  });

  it('falling from rest at 30 M reaches the horizon, takes the textbook proper time, and the distant clock runs ever faster', () => {
    const ship = new Ship({ spin: 0, fuel: 0 }, { position: at(30), beta: { x: 0, y: 0, z: 0 } });
    let T = 0;
    let lastRate = 1;
    while (ship.status === 'flying' && T < 5000) {
      T += 1;
      ship.advanceTo(T);
      if (ship.status === 'flying') {
        const rate = ship.timeDilation;
        expect(rate).toBeGreaterThanOrEqual(lastRate * 0.999);
        lastRate = rate;
      }
    }
    expect(ship.status).toBe('horizon');
    // proper time of a radial drop from rest at r0 to the horizon r = 2: the cycloid of MTW §25.4
    const r0 = 30;
    // cycloid: r = (r0/2)(1 + cos η), τ = (r0/2)^{3/2} (η + sin η)
    const etaH = Math.acos((2 * 2) / r0 - 1);
    const tau = Math.pow(r0 / 2, 1.5) * (etaH + Math.sin(etaH));
    expect(ship.tau).toBeGreaterThan(tau - 0.5);
    expect(ship.tau).toBeLessThan(tau + 0.5);
    expect(ship.altitude).toBeLessThan(HORIZON_CONTACT + 1e-6);
  });

  it('a ship pushed outward at escape speed leaves; an outward ship inside the photon sphere with little fuel falls in', () => {
    const pos = at(8);
    const out = directionFromHeading(pos, Math.PI / 2, 0); // straight out
    const gone = new Ship({ spin: 0, fuel: 0 }, { position: pos, beta: scale(out, Math.sqrt(2 / 8) + 0.05) });
    for (let T = 0; T < 3000 && gone.status === 'flying'; T += 5) gone.advanceTo(T);
    expect(gone.status).toBe('lost');
    const low = at(2.4);
    const nearOut = directionFromHeading(low, Math.PI / 2, 0);
    const falls = new Ship({ spin: 0, fuel: 0 }, { position: low, beta: scale(nearOut, 0.1) });
    for (let T = 0; T < 200 && falls.status === 'flying'; T += 0.5) falls.advanceTo(T);
    expect(falls.status).toBe('horizon');
  });

  it('reports the tide: negligible for a supermassive hole, large for a stellar one, and growing inwards', () => {
    const near = new Ship({ spin: 0, fuel: 0 }, { position: at(3), beta: { x: 0, y: 0, z: 0 } });
    const far = new Ship({ spin: 0, fuel: 0 }, { position: at(30), beta: { x: 0, y: 0, z: 0 } });
    expect(near.tide(4.3e6).g).toBeLessThan(1e-2);
    expect(near.tide(10).g).toBeGreaterThan(10);
    expect(near.tide(10).g / far.tide(10).g).toBeGreaterThan(500);
  });
});
