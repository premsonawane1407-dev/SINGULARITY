import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../camera/orbitMath';
import { composeVelocities, lorentzFactor, pilotDopplerFactor, rapidity, viewDirectionInShipFrame, viewDirectionInZamoFrame } from './observer';

/** Reference: the explicit 4×4 Lorentz boost of a 4-vector (E, p) by velocity β, written independently of observer.ts. */
function boost4(v: [number, number, number, number], b: Vec3): [number, number, number, number] {
  const b2 = b.x * b.x + b.y * b.y + b.z * b.z;
  const g = 1 / Math.sqrt(1 - b2);
  const bp = b.x * v[1] + b.y * v[2] + b.z * v[3];
  const k = b2 > 0 ? (g - 1) / b2 : 0;
  return [g * (v[0] - bp), v[1] + (k * -bp * 0 + (k * (bp) - g * v[0])) * b.x, v[2] + (k * bp - g * v[0]) * b.y, v[3] + (k * bp - g * v[0]) * b.z];
}

const unit = (x: number, y: number, z: number): Vec3 => {
  const n = Math.hypot(x, y, z);
  return { x: x / n, y: y / n, z: z / n };
};
const len = (a: Vec3) => Math.hypot(a.x, a.y, a.z);

const betas: Vec3[] = [
  { x: 0, y: 0, z: 0 },
  { x: 0.3, y: 0, z: 0 },
  { x: 0, y: -0.6, z: 0.2 },
  { x: 0.5, y: 0.5, z: 0.5 },
  { x: -0.9, y: 0.1, z: 0.2 },
  { x: 0.1, y: 0.2, z: -0.95 * Math.sqrt(1 - 0.05) },
];
const dirs: Vec3[] = [unit(1, 0, 0), unit(0, 1, 0), unit(-1, 0.2, 0.3), unit(0.3, -0.7, 0.4), unit(0.2, 0.2, -1), unit(-1, -1, -1)];

describe('the pilot sees the sky through a Lorentz boost of the ZAMO frame', () => {
  it('a photon seen in direction n by the ZAMO is seen by the pilot in the direction and with the energy of the explicit 4×4 boost', () => {
    for (const beta of betas) {
      for (const nZamo of dirs) {
        // the photon travels along −n: 4-momentum (1, −n) in the ZAMO frame; the pilot's frame moves with β, so boost by β
        const p = boost4([1, -nZamo.x, -nZamo.y, -nZamo.z], beta);
        const nShipRef = unit(-p[1], -p[2], -p[3]);
        const nShip = viewDirectionInShipFrame(nZamo, beta);
        expect(len(nShip)).toBeCloseTo(1, 12);
        expect(nShip.x).toBeCloseTo(nShipRef.x, 11);
        expect(nShip.y).toBeCloseTo(nShipRef.y, 11);
        expect(nShip.z).toBeCloseTo(nShipRef.z, 11);
        // energy ratio E_pilot / E_zamo
        expect(pilotDopplerFactor(nShip, beta)).toBeCloseTo(p[0], 11);
      }
    }
  });

  it('the two directions are inverse maps and stay unit vectors', () => {
    for (const beta of betas) {
      for (const n of dirs) {
        const back = viewDirectionInZamoFrame(viewDirectionInShipFrame(n, beta), beta);
        expect(back.x).toBeCloseTo(n.x, 12);
        expect(back.y).toBeCloseTo(n.y, 12);
        expect(back.z).toBeCloseTo(n.z, 12);
      }
    }
  });

  it('aberration: the sky bunches up ahead — a source 90° off the ZAMO axis is seen ahead of 90° by the pilot', () => {
    const beta = { x: 0.8, y: 0, z: 0 };
    const side = viewDirectionInShipFrame({ x: 0, y: 1, z: 0 }, beta);
    expect(side.x).toBeCloseTo(0.8, 12); // cos α′ = β for a source at right angles in the other frame
    // looking straight ahead and straight back keep their directions
    expect(viewDirectionInShipFrame({ x: 1, y: 0, z: 0 }, beta).x).toBeCloseTo(1, 12);
    expect(viewDirectionInShipFrame({ x: -1, y: 0, z: 0 }, beta).x).toBeCloseTo(-1, 12);
  });

  it('Doppler: ahead 1/(γ(1−β)) = √((1+β)/(1−β)), behind its inverse, at 90° (pilot frame) 1/γ', () => {
    const b = 0.6;
    const beta = { x: b, y: 0, z: 0 };
    expect(pilotDopplerFactor({ x: 1, y: 0, z: 0 }, beta)).toBeCloseTo(Math.sqrt((1 + b) / (1 - b)), 12);
    expect(pilotDopplerFactor({ x: -1, y: 0, z: 0 }, beta)).toBeCloseTo(Math.sqrt((1 - b) / (1 + b)), 12);
    expect(pilotDopplerFactor({ x: 0, y: 1, z: 0 }, beta)).toBeCloseTo(1 / lorentzFactor(beta), 12);
  });

  it('no motion changes nothing', () => {
    const n = unit(0.3, -0.4, 0.8);
    const zero = { x: 0, y: 0, z: 0 };
    expect(viewDirectionInShipFrame(n, zero)).toEqual(n);
    expect(viewDirectionInZamoFrame(n, zero)).toEqual(n);
    expect(pilotDopplerFactor(n, zero)).toBe(1);
  });

  it('a speed at or above c is refused', () => {
    expect(() => lorentzFactor({ x: 1, y: 0, z: 0 })).toThrow(RangeError);
    expect(() => lorentzFactor({ x: 0.8, y: 0.7, z: 0 })).toThrow(RangeError);
  });
});

describe('velocity addition', () => {
  it('matches the 4-vector boost of the velocity, never reaches c, and is not commutative for different directions', () => {
    for (const beta of betas.slice(1)) {
      for (const delta of [{ x: 0.2, y: 0.1, z: -0.3 }, { x: -0.5, y: 0, z: 0 }, { x: 0, y: 0.7, z: 0.1 }]) {
        // the body's 4-velocity in the pilot's frame, boosted *back* to the ZAMO frame (velocity −β of the ZAMO relative to the pilot is
        // not needed: the pilot moves with +β relative to the ZAMO, so the ZAMO sees the body boosted by −(−β) …) — done explicitly:
        const g = 1 / Math.sqrt(1 - (delta.x ** 2 + delta.y ** 2 + delta.z ** 2));
        const u = boost4([g, g * delta.x, g * delta.y, g * delta.z], { x: -beta.x, y: -beta.y, z: -beta.z });
        const ref = { x: u[1] / u[0], y: u[2] / u[0], z: u[3] / u[0] };
        const sum = composeVelocities(beta, delta);
        expect(sum.x).toBeCloseTo(ref.x, 11);
        expect(sum.y).toBeCloseTo(ref.y, 11);
        expect(sum.z).toBeCloseTo(ref.z, 11);
        expect(len(sum)).toBeLessThan(1);
      }
    }
    const a = { x: 0.6, y: 0, z: 0 };
    const b = { x: 0, y: 0.6, z: 0 };
    expect(composeVelocities(a, b).y).not.toBeCloseTo(composeVelocities(b, a).y, 3);
  });

  it('along one line rapidities add: two burns of 0.5 c-rapidity make 1.0', () => {
    let beta = { x: 0, y: 0, z: 0 };
    const step = Math.tanh(0.25);
    for (let i = 0; i < 4; i++) beta = composeVelocities(beta, { x: step, y: 0, z: 0 });
    expect(rapidity(beta.x)).toBeCloseTo(1.0, 12);
  });
});
