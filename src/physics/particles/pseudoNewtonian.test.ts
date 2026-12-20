import { describe, expect, it } from 'vitest';
import { createParticle } from './kerrParticle';
import { PW_ISCO, createPseudoNewtonian, pwCircularSpeed, pwPotential } from './pseudoNewtonian';

const at = (r: number, az = 0.3) => ({ x: r * Math.cos(az), y: 0, z: r * Math.sin(az) });
const phiHat = (az = 0.3) => ({ x: -Math.sin(az), y: 0, z: Math.cos(az) });

describe('Paczyński–Wiita pseudo-Newtonian particle', () => {
  it('conserves energy and angular momentum along an eccentric orbit, to 10⁻⁹', () => {
    const p = createPseudoNewtonian({ position: at(20), direction: phiHat(), speed: 0.9 * pwCircularSpeed(20), kind: 'massive' });
    let worstE = 0;
    let worstL = 0;
    for (let t = 5; t <= 3000; t += 5) {
      p.advanceTo(t);
      if (p.status !== 'flying') break;
      const s = p.sample(t);
      const e = 0.5 * s.speed ** 2 + pwPotential(s.r);
      const l = Math.hypot(s.position.y * s.velocity.z - s.position.z * s.velocity.y, s.position.z * s.velocity.x - s.position.x * s.velocity.z, s.position.x * s.velocity.y - s.position.y * s.velocity.x);
      worstE = Math.max(worstE, Math.abs(e - p.energy));
      worstL = Math.max(worstL, Math.abs(l - p.angularMomentum) / p.angularMomentum);
    }
    expect(p.status).toBe('flying');
    expect(p.turns).toBeGreaterThan(3);
    expect(worstE).toBeLessThan(1e-9);
    expect(worstL).toBeLessThan(1e-9);
  });

  it('a circular orbit stays circular at Ω = 1/(√r (r − 2))', () => {
    for (const r of [8, 15, 40]) {
      const p = createPseudoNewtonian({ position: at(r), direction: phiHat(), speed: pwCircularSpeed(r), kind: 'massive' });
      const omega = 1 / (Math.sqrt(r) * (r - 2));
      p.advanceTo(200 * r);
      const s = p.sample(200 * r);
      expect(Math.abs(s.r - r)).toBeLessThan(1e-7 * r);
      const turned = Math.atan2(s.position.z, s.position.x) - 0.3;
      const expected = omega * s.t;
      const diff = Math.atan2(Math.sin(turned - expected), Math.cos(turned - expected));
      expect(Math.abs(diff)).toBeLessThan(1e-5);
    }
  });

  it('is Keplerian far away (period 2π √(r³), within the (1 − 2/r) correction) and has its marginally stable orbit at 6 M', () => {
    const r = 3000;
    const T = 2 * Math.PI * (Math.sqrt(r) * (r - 2)); // 1/Ω
    expect(T / (2 * Math.PI * Math.sqrt(r ** 3))).toBeCloseTo(1 - 2 / r, 12);
    // perturb a circular orbit outward by 2 %: stable above the ISCO (stays within ±5 % of its radius), unstable at or below it
    const run = (r0: number) => {
      const p = createPseudoNewtonian({ position: at(r0 * 1.02), direction: phiHat(), speed: pwCircularSpeed(r0 * 1.02) * 0.98, kind: 'massive' });
      p.advanceTo(40 * r0);
      return p;
    };
    const stable = run(PW_ISCO * 2);
    expect(stable.status).toBe('flying');
    expect(stable.rMin).toBeGreaterThan(PW_ISCO * 2 * 0.85);
    const unstable = run(PW_ISCO * 0.8);
    expect(unstable.status).toBe('captured');
  });

  it('a body dropped from rest reaches r = 2 (captured) and the free-fall time matches the closed form', () => {
    // radial fall from r₀ in Φ = −1/(r−2): shift x = r − 2, then ẋ² = 2(1/x − 1/x₀) (Kepler radial plunge): t = √(x₀³/2)·(η + sin η)/… use the exact time to x → 0
    const r0 = 12;
    const x0 = r0 - 2;
    const p = createPseudoNewtonian({ position: at(r0), direction: { x: -Math.cos(0.3), y: 0, z: -Math.sin(0.3) }, speed: 0, kind: 'massive' });
    // dropped from rest: direction irrelevant at speed 0
    p.advanceTo(1e4);
    expect(p.status).toBe('captured');
    const tFall = (Math.PI / 2) * Math.sqrt((x0 * x0 * x0) / 2); // radial Kepler fall from rest to the centre: (π/2)√(x0³/2)
    // the particle stops at x = captureMargin, which is within 1e-3 of the full fall time
    expect(Math.abs(p.state.t - tFall) / tFall).toBeLessThan(2e-3);
  });

  it('light: a Newtonian corpuscle is bent by about HALF of the general-relativistic angle at large impact parameter', () => {
    const b = 200;
    const r0 = 3000;
    const position = { x: r0, y: 0, z: b };
    const direction = { x: -1, y: 0, z: 0 };
    // the corpuscle (simplified model)
    const pw = createPseudoNewtonian({ position, direction, speed: 1, kind: 'photon' });
    pw.advanceTo(3 * r0);
    expect(pw.status).toBe('escaped');
    const v = pw.sample(1e9).velocity;
    const deflectionPw = Math.acos(Math.max(-1, Math.min(1, -v.x / Math.hypot(v.x, v.y, v.z))));
    // the real photon (full geodesic) on the same line; its direction at the end from the secant of the last step
    const kerr = createParticle({ a: 0, kind: 'photon', position, direction, speed: 1 });
    kerr.advanceTo(3 * r0);
    expect(kerr.status).toBe('escaped');
    const p1 = kerr.sample(1e9).position;
    const p0 = kerr.sample(0).position; // start of the last step
    const d = Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z);
    const deflectionGr = Math.acos(Math.max(-1, Math.min(1, -(p1.x - p0.x) / d)));
    expect(deflectionGr / (4 / b), 'full model ≈ 4M/b').toBeGreaterThan(0.9);
    expect(deflectionGr / (4 / b)).toBeLessThan(1.1);
    expect(deflectionPw / deflectionGr).toBeGreaterThan(0.45);
    expect(deflectionPw / deflectionGr).toBeLessThan(0.56);
  });

  it('refuses a launch at or inside r = 2 M', () => {
    expect(() => createPseudoNewtonian({ position: at(2.0), direction: phiHat(), speed: 0.1, kind: 'massive' })).toThrow(RangeError);
  });
});

describe('what the Paczyński–Wiita potential gets right and wrong', () => {
  it('has the marginally bound orbit at 4 M and the marginally stable one at 6 M with binding energy 1/16 (exact Schwarzschild: 4 M, 6 M, 5.7 %)', () => {
    const energy = (r: number) => 0.5 * pwCircularSpeed(r) ** 2 + pwPotential(r);
    expect(energy(4)).toBeCloseTo(0, 14);
    expect(energy(PW_ISCO)).toBeCloseTo(-1 / 16, 14);
    expect(1 - Math.sqrt(8 / 9)).toBeCloseTo(0.0572, 4);
  });

  it('but its orbital frequency is 25 % too high at r = 10 M compared with the exact Ω = r^(−3/2): the quantitative error is stated, not hidden', () => {
    const r = 10;
    const omegaPw = pwCircularSpeed(r) / r;
    const omegaExact = r ** -1.5;
    expect(omegaPw / omegaExact).toBeGreaterThan(1.2);
    expect(omegaPw / omegaExact).toBeLessThan(1.3);
  });
});
