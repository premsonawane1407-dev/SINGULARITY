import { describe, expect, it } from 'vitest';
import { circularOrbitAngularMomentum, circularOrbitEnergy, circularOrbitOmega, outerHorizonRadius } from '../calculations/Kerr';
import {
  KerrParticle,
  circularSpeed,
  createParticle,
  directionFromHeading,
  escapeSpeed,
  launchParticle,
  localMotion,
  particlePolarPotential,
  particleRadialAcceleration,
  particleRadialPotential,
  particleUAcceleration,
  particleUPotential,
  type LaunchInput,
} from './kerrParticle';
import { integrateKerrGeodesicHamiltonian, particleHamiltonian } from './kerrParticleReference';

const scenePos = (r: number, theta: number, az: number) => ({ x: r * Math.sin(theta) * Math.cos(az), y: r * Math.cos(theta), z: r * Math.sin(theta) * Math.sin(az) });

interface Opts {
  a: number;
  kind?: 'massive' | 'photon';
  r: number;
  theta?: number;
  az?: number;
  speed?: number;
  heading?: number;
  tilt?: number;
}
function input(o: Opts): LaunchInput {
  const position = scenePos(o.r, o.theta ?? Math.PI / 2, o.az ?? 0.3);
  return { a: o.a, kind: o.kind ?? 'massive', position, direction: directionFromHeading(position, o.heading ?? 0, o.tilt ?? 0), speed: o.speed ?? 0.3 };
}

/** Run until the coordinate time `t` and return the state there. */
function stateAt(p: KerrParticle, t: number) {
  p.advanceTo(t);
  return p.sample(t);
}

describe('the launch map (ZAMO frame → E, L, Q, ṙ, μ̇)', () => {
  it('puts every launch on the mass shell and on the radial and polar potentials (matter and light, five spins)', () => {
    let worst = 0;
    let n = 0;
    for (const a of [0, 0.5, 0.9, -0.7, 0.998]) {
      for (const kind of ['massive', 'photon'] as const) {
        for (const r of [3, 6, 15]) {
          for (const theta of [Math.PI / 2, 1.2, 0.5]) {
            for (const heading of [0, 0.9, -2.0, 3.0]) {
              for (const tilt of [0, 0.4, -0.8]) {
                for (const speed of kind === 'massive' ? [0.1, 0.6, 0.95] : [1]) {
                  const l = launchParticle(input({ a, kind, r, theta, heading, tilt, speed }));
                  const { constants: c, state: s } = l;
                  const R = particleRadialPotential(s.r, c);
                  const scaleR = Math.max(s.rd * s.rd, Math.abs(R), (c.E * s.r * s.r) ** 2, 1);
                  const Th = particlePolarPotential(s.mu, c);
                  const scaleT = Math.max(s.mud * s.mud, Math.abs(Th), c.Q, c.L * c.L, 1);
                  // the full inverse metric knows nothing about R or Θ: H = −m²/2 for the covariant momentum
                  const sinTheta = Math.sqrt(1 - s.mu * s.mu);
                  const delta = s.r * s.r - 2 * s.r + a * a;
                  const H = particleHamiltonian(s.r, Math.acos(s.mu), s.rd / delta, -s.mud / sinTheta, a, c.E, c.L);
                  const shell = Math.abs(H + 0.5 * c.mass2);
                  worst = Math.max(worst, Math.abs(s.rd * s.rd - R) / scaleR, Math.abs(s.mud * s.mud - Th) / scaleT, shell / Math.max(1, c.E * c.E * 4));
                  n += 1;
                }
              }
            }
          }
        }
      }
    }
    expect(n).toBeGreaterThan(2000);
    expect(worst).toBeLessThan(1e-11); // measured ≈ 1e-14
  });

  it('refuses a launch inside the horizon and a speed of c or more for matter', () => {
    expect(() => launchParticle(input({ a: 0, r: 2.0 }))).toThrow(RangeError);
    expect(() => launchParticle({ ...input({ a: 0, r: 10 }), speed: 1 })).toThrow(RangeError);
  });
});

describe('the radial equation in u = 1/r (what the engine steps)', () => {
  it('is the same equation as R(r): U(u) = u⁴ R(1/u) and ü = −½R′u² + 2R u³, for matter and light, any spin', () => {
    for (const a of [0, 0.7, -0.9, 0.998]) {
      for (const kind of ['massive', 'photon'] as const) {
        const { constants: c } = launchParticle(input({ a, kind, r: 9, theta: 1.1, heading: 0.7, tilt: 0.4, speed: 0.5 }));
        for (const r of [1.8, 3, 7, 40, 500]) {
          const u = 1 / r;
          const R = particleRadialPotential(r, c);
          const dR = 2 * particleRadialAcceleration(r, c);
          expect(particleUPotential(u, c)).toBeCloseTo(u ** 4 * R, 9);
          expect(particleUAcceleration(u, c)).toBeCloseTo(-0.5 * dR * u * u + 2 * R * u ** 3, 9);
        }
      }
    }
  });
});

describe('circular orbits (closed forms of Bardeen, Press & Teukolsky 1972)', () => {
  it('launching at the circular speed gives E and L of the closed forms, Q = 0 and a double root of R (prograde and retrograde)', () => {
    for (const a of [0, 0.5, 0.9, -0.6, 0.998]) {
      for (const r of [4, 6, 10, 25]) {
        for (const retrograde of [false, true]) {
          const v = circularSpeed(r, a, retrograde);
          if (!Number.isFinite(v)) continue;
          const l = launchParticle(input({ a, r, theta: Math.PI / 2, speed: v, heading: retrograde ? Math.PI : 0 }));
          const aa = retrograde ? -a : a;
          const sign = retrograde ? -1 : 1;
          expect(l.constants.E, `E a=${a} r=${r} retro=${retrograde}`).toBeCloseTo(circularOrbitEnergy(r, aa), 10);
          expect(l.constants.L, `L a=${a} r=${r} retro=${retrograde}`).toBeCloseTo(sign * circularOrbitAngularMomentum(r, aa), 9);
          expect(Math.abs(l.constants.Q)).toBeLessThan(1e-9);
          expect(Math.abs(particleRadialPotential(r, l.constants))).toBeLessThan(1e-8 * r ** 4);
          expect(Math.abs(particleRadialAcceleration(r, l.constants))).toBeLessThan(1e-7 * r ** 3);
        }
      }
    }
  });

  it('the Schwarzschild circular speed is v = √(1/(r − 2)) and the time dilation is 1/√(1 − 3/r)', () => {
    for (const r of [4, 6, 10, 40]) {
      expect(circularSpeed(r, 0)).toBeCloseTo(Math.sqrt(1 / (r - 2)), 12);
      const l = launchParticle(input({ a: 0, r, speed: circularSpeed(r, 0) }));
      expect(localMotion(l.state, l.constants).timeDilation).toBeCloseTo(1 / Math.sqrt(1 - 3 / r), 10);
    }
  });

  it('has no circular orbit inside the photon orbit', () => {
    expect(circularSpeed(2.9, 0)).toBeNaN();
  });

  it('a circular orbit stays circular and turns at Ω = 1/(r^(3/2) + a) for several periods', () => {
    for (const [a, r] of [[0, 10], [0.9, 8], [-0.9, 12], [0.998, 3]] as const) {
      const v = circularSpeed(r, a);
      const p = createParticle(input({ a, r, speed: v, theta: Math.PI / 2 }));
      const omega = circularOrbitOmega(r, a);
      const T = (2 * Math.PI) / omega;
      const phi0 = p.state.phi;
      for (const k of [0.25, 1, 2.5, 5]) {
        const s = stateAt(p, k * T);
        expect(Math.abs(s.r - r), `r a=${a} r=${r} after ${k} periods`).toBeLessThan(1e-7 * r);
        expect(Math.abs(s.mu), 'stays in the equatorial plane').toBeLessThan(1e-10);
        const turned = s.phi - phi0;
        expect(Math.abs(turned - omega * s.t), `φ a=${a} r=${r}`).toBeLessThan(1e-6 * omega * s.t);
      }
    }
  });
});

describe('escape speed', () => {
  it('is √(2/r) for a static observer (Schwarzschild) and gives E = 1 exactly in any direction and at any spin', () => {
    expect(escapeSpeed(10, 0, 0, 0.3)).toBeCloseTo(Math.sqrt(2 / 10), 12);
    for (const a of [0, 0.9, -0.5]) {
      for (const heading of [0, 1.2, 2.5, Math.PI]) {
        const r = 9;
        const pos = scenePos(r, Math.PI / 2, 0.7);
        const dir = directionFromHeading(pos, heading, 0);
        const nPhi = Math.cos(heading);
        const v = escapeSpeed(r, 0, a, nPhi);
        const l = launchParticle({ a, kind: 'massive', position: pos, direction: dir, speed: v });
        expect(l.constants.E, `a=${a} heading=${heading}`).toBeCloseTo(1, 12);
      }
    }
  });
});

describe('conservation along the path', () => {
  it('keeps ṙ² = R(r) and μ̇² = Θμ(μ) to 10⁻⁸ (relative to their largest term) over eccentric, inclined orbits, a = 0.9 and −0.7', () => {
    for (const a of [0.9, -0.7]) {
      const p = createParticle(input({ a, r: a > 0 ? 14 : 22, theta: 1.0, speed: a > 0 ? 0.22 : 0.2, heading: 0.35, tilt: 0.5 }));
      let worstR = 0;
      let worstT = 0;
      for (let t = 5; t <= 1500; t += 5) {
        p.advanceTo(t);
        if (p.status !== 'flying') break;
        const s = p.state;
        const c = p.constants;
        const bigP = c.E * (s.r * s.r + c.a * c.a) - c.a * c.L; // R = P² − Δ·(…): P² is the scale of the cancellation
        worstR = Math.max(worstR, Math.abs(s.rd * s.rd - particleRadialPotential(s.r, c)) / Math.max(s.rd * s.rd, bigP * bigP));
        worstT = Math.max(worstT, Math.abs(s.mud * s.mud - particlePolarPotential(s.mu, c)) / Math.max(s.mud * s.mud, c.Q + c.L * c.L, 1));
      }
      expect(p.status).toBe('flying');
      expect(worstR, `radial drift a=${a}`).toBeLessThan(1e-8); // measured ≈ 7e-10
      expect(worstT, `polar drift a=${a}`).toBeLessThan(5e-8); // measured ≈ 1e-8
    }
  });

  it('halving every step changes the position after 600 M by less than 10⁻⁶ M', () => {
    const o = input({ a: 0.9, r: 12, theta: 1.1, speed: 0.3, heading: 0.5, tilt: 0.4 });
    const coarse = stateAt(createParticle(o), 600);
    const fine = stateAt(createParticle(o, { stepScale: 0.5 }), 600);
    expect(Math.hypot(coarse.position.x - fine.position.x, coarse.position.y - fine.position.y, coarse.position.z - fine.position.z)).toBeLessThan(1e-6);
    expect(Math.abs(coarse.tau - fine.tau)).toBeLessThan(1e-6);
  });

  it('interpolation between steps (Hermite) agrees with a ten-times-finer run at arbitrary times', () => {
    const o = input({ a: 0.5, r: 9, theta: 1.3, speed: 0.4, heading: 0.2, tilt: 0.3 });
    const coarse = createParticle(o);
    const fine = createParticle(o, { stepScale: 0.1 });
    let worst = 0;
    for (let t = 3.137; t < 200; t += 7.311) {
      coarse.advanceTo(t);
      fine.advanceTo(t);
      const a = coarse.sample(t).position;
      const b = fine.sample(t).position;
      worst = Math.max(worst, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
    }
    expect(worst).toBeLessThan(2e-6);
  });
});

describe('analytic Schwarzschild results', () => {
  /** Orbit between r_p and r_a: L² and E² from V(r_p) = V(r_a) = E². */
  function orbitConstants(rp: number, ra: number) {
    const f = (r: number) => 1 - 2 / r;
    const L2 = (f(rp) - f(ra)) / (f(ra) / (ra * ra) - f(rp) / (rp * rp));
    const E2 = f(ra) * (1 + L2 / (ra * ra));
    return { L: Math.sqrt(L2), E: Math.sqrt(E2) };
  }

  /** Periapsis advance per radial period from the exact quadrature Δφ = 2∫ L dr / (r² √(E² − V)) − 2π (Chebyshev nodes remove the end-point singularity). */
  function exactAdvance(rp: number, ra: number) {
    const { L, E } = orbitConstants(rp, ra);
    const c = 0.5 * (ra + rp);
    const d = 0.5 * (ra - rp);
    const N = 4000;
    let sum = 0;
    for (let k = 0; k < N; k++) {
      const chi = ((k + 0.5) * Math.PI) / N;
      const r = c + d * Math.cos(chi);
      const e2v = E * E - (1 - 2 / r) * (1 + (L * L) / (r * r));
      const g = e2v / ((r - rp) * (ra - r)); // smooth and positive
      sum += L / (r * r * Math.sqrt(g));
    }
    return (2 * sum * Math.PI) / N - 2 * Math.PI;
  }

  it('periapsis advance per orbit matches the exact quadrature (r_p = 12, r_a = 30; and the strong-field case 7 … 20)', () => {
    for (const [rp, ra] of [[12, 30], [7, 20]] as const) {
      const { E } = orbitConstants(rp, ra);
      const alpha = Math.sqrt(1 - 2 / ra);
      const gamma = E / alpha;
      const v = Math.sqrt(1 - 1 / (gamma * gamma));
      const p = createParticle(input({ a: 0, r: ra, theta: Math.PI / 2, speed: v, heading: 0 }));
      expect(p.constants.L).toBeCloseTo(orbitConstants(rp, ra).L, 9);
      // find the first two periapses: ṙ changes from − to + there
      const periapsisPhi: number[] = [];
      let prev = p.state.rd;
      let tPrev = p.state.t;
      while (periapsisPhi.length < 2 && p.state.t < 5000) {
        p.advanceTo(p.state.t + 1e-9); // one step
        const rd = p.state.rd;
        if (prev < 0 && rd >= 0) {
          let lo = tPrev; // the root is inside the step just taken, [tPrev, t]: sample() interpolates exactly there
          let hi = p.state.t;
          for (let i = 0; i < 60; i++) {
            const mid = 0.5 * (lo + hi);
            if (p.sample(mid).state.rd < 0) lo = mid;
            else hi = mid;
          }
          periapsisPhi.push(p.sample(0.5 * (lo + hi)).phi);
        }
        prev = rd;
        tPrev = p.state.t;
      }
      expect(periapsisPhi).toHaveLength(2);
      const advance = Math.abs(periapsisPhi[1]! - periapsisPhi[0]!) - 2 * Math.PI;
      const exact = exactAdvance(rp, ra);
      expect(advance, `r_p=${rp} r_a=${ra}`).toBeGreaterThan(0.05);
      expect(Math.abs(advance - exact), `r_p=${rp} r_a=${ra}`).toBeLessThan(2e-6);
    }
  });

  it('a body dropped from rest at r = 20 reaches the horizon after the proper time of the cycloid τ = √(r₀³/8) (η + sin η)', () => {
    const r0 = 20;
    const p = createParticle(input({ a: 0, r: r0, speed: 0, theta: Math.PI / 2 }));
    p.advanceTo(1e5);
    expect(p.status).toBe('captured');
    const rEnd = p.state.r;
    // r = (r₀/2)(1 + cos η); proper time τ = √(r₀³/8)(η + sin η); coordinate time (Misner–Thorne–Wheeler 25.31)
    const eta = Math.acos((2 * rEnd) / r0 - 1);
    const k = Math.sqrt(r0 / 2 - 1);
    const tauExact = Math.sqrt((r0 * r0 * r0) / 8) * (eta + Math.sin(eta));
    const tExact = 2 * Math.log(Math.abs((k + Math.tan(eta / 2)) / (k - Math.tan(eta / 2)))) + 2 * k * (eta + (r0 / 4) * (eta + Math.sin(eta)));
    expect(Math.abs(p.state.tau - tauExact), 'proper time').toBeLessThan(2e-5 * tauExact);
    expect(Math.abs(p.state.t - tExact), 'coordinate time').toBeLessThan(2e-5 * tExact);
    // the distant clock runs ahead of the falling one, and ever more so as the horizon is approached
    expect(p.state.t).toBeGreaterThan(p.state.tau);
  });

  it('matter coming in with E = 1 is captured for L < 4 M and scattered for L > 4 M (marginally bound orbit)', () => {
    const r0 = 300;
    const v = escapeSpeed(r0, 0, 0, 0);
    const gamma = 1 / Math.sqrt(1 - v * v);
    const run = (L: number) => {
      const nPhi = L / (r0 * gamma * v);
      const p = createParticle(input({ a: 0, r: r0, theta: Math.PI / 2, speed: v, heading: -Math.acos(nPhi) }));
      p.advanceTo(2e5);
      return p;
    };
    expect(run(3.97).status).toBe('captured');
    const out = run(4.03);
    expect(out.status).toBe('escaped');
    expect(out.rMin).toBeGreaterThan(3.9); // turned around close to the unstable orbit at r = 4
    expect(out.rMin).toBeLessThan(5.5);
  });

  it('light with impact parameter b < 3√3 M is captured and with b > 3√3 M is deflected and escapes', () => {
    const r0 = 300;
    const alpha = Math.sqrt(1 - 2 / r0);
    const run = (b: number) => {
      const nPhi = (b * alpha) / r0; // L/E = r n_φ / α
      const p = createParticle(input({ a: 0, kind: 'photon', r: r0, theta: Math.PI / 2, heading: -Math.acos(nPhi) }));
      p.advanceTo(5e3);
      return p;
    };
    const critical = 3 * Math.sqrt(3);
    expect(run(critical - 0.02).status).toBe('captured');
    const out = run(critical + 0.02);
    expect(out.status).toBe('escaped');
    expect(out.rMin).toBeGreaterThan(2.9);
    expect(out.rMin).toBeLessThan(3.6);
  });
});

describe('against the independent Hamiltonian integrator (full metric, proper time, Dormand–Prince 5(4))', () => {
  const cases: Array<{ name: string; o: Opts; times: number[] }> = [
    { name: 'a = 0.9, inclined bound orbit', o: { a: 0.9, r: 12, theta: 1.2, speed: 0.35, heading: 0.4, tilt: 0.5 }, times: [40, 120, 250] },
    { name: 'a = −0.7, eccentric inclined orbit', o: { a: -0.7, r: 15, theta: 1.0, speed: 0.2, heading: -0.3, tilt: 0.6 }, times: [60, 180, 300] },
    { name: 'a = 0.998, plunging orbit', o: { a: 0.998, r: 9, theta: 1.4, speed: 0.15, heading: -0.9, tilt: 0.2 }, times: [10, 20, 30] },
    { name: 'a = 0.5, light from r = 8', o: { a: 0.5, kind: 'photon', r: 8, theta: 1.3, heading: 2.0, tilt: 0.3 }, times: [10, 25, 45] },
    { name: 'a = 0, equatorial matter, strong field', o: { a: 0, r: 7, theta: Math.PI / 2, speed: 0.4, heading: 0.1, tilt: 0 }, times: [30, 90, 200] },
  ];
  for (const { name, o, times } of cases) {
    it(name, () => {
      const launch = launchParticle(input(o));
      const { constants: c, state: s } = launch;
      const delta = s.r * s.r - 2 * s.r + c.a * c.a;
      const ref = integrateKerrGeodesicHamiltonian(
        { a: c.a, mass2: c.mass2, E: c.E, L: c.L, r: s.r, theta: Math.acos(s.mu), phi: s.phi, pr: s.rd / delta, pth: -s.mud / Math.sqrt(1 - s.mu * s.mu) },
        times,
      );
      const p = new KerrParticle(launch, o.kind ?? 'massive');
      const usable = ref.points.length;
      expect(usable).toBeGreaterThan(0);
      for (let i = 0; i < usable; i++) {
        const want = ref.points[i]!;
        const got = stateAt(p, want.t);
        expect(want.shellError).toBeLessThan(1e-9);
        expect(Math.abs(got.r - want.r), `r at t=${want.t}`).toBeLessThan(2e-5 * Math.max(1, want.r));
        expect(Math.abs(Math.acos(got.mu) - want.theta), `θ at t=${want.t}`).toBeLessThan(2e-5);
        expect(Math.abs(got.phi - want.phi), `φ at t=${want.t}`).toBeLessThan(2e-5);
        if (c.mass2 === 1) expect(Math.abs(got.tau - want.lambda), `τ at t=${want.t}`).toBeLessThan(2e-5 * Math.max(1, want.lambda));
      }
      if (ref.captured) expect(['captured', 'flying']).toContain(p.status);
    });
  }
});

describe('particles that pass over the spin axis', () => {
  // r = 12, θ = 0.3 rad, moving exactly toward the pole (L = 0 in exact arithmetic): the launcher floors |L| at 1e-6 and
  // φ then swings through π in a few steps, so the particle comes out on the opposite meridian, as it must.
  const o = input({ a: 0.9, r: 12, theta: 0.3, speed: 0.12, heading: 0, tilt: Math.PI / 2 });

  it('goes over the pole, comes out on the opposite meridian, and agrees with a ten-times-finer integration to 10⁻⁴ M', () => {
    // (the finer integration is itself the same method: this checks that the pole passage is resolved, not the method)
    const coarse = createParticle(o);
    const fine = createParticle(o, { stepScale: 0.1 });
    const start = coarse.sample(0).position;
    let worst = 0;
    let closest = 1;
    let after: { x: number; z: number } | undefined;
    for (let t = 2; t <= 50; t += 2) {
      // advance one step at a time so that the closest approach is not missed between the checks
      while (coarse.state.t < t) {
        coarse.advanceTo(coarse.state.t + 1e-9);
        closest = Math.min(closest, 1 - Math.abs(coarse.state.mu));
      }
      fine.advanceTo(t);
      expect(coarse.status).toBe('flying');
      const a = coarse.sample(t);
      const b = fine.sample(t);
      if (a.mu < 0.99 && closest < 1e-4) after = a.position; // past the pole
      worst = Math.max(worst, Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y, a.position.z - b.position.z));
    }
    expect(closest, 'the orbit gets within 0.8° of the axis').toBeLessThan(1e-4);
    expect(after).toBeDefined();
    // the meridian after the pole is the opposite one: the (x, z) direction has turned by π
    const cosTurn = (start.x * after!.x + start.z * after!.z) / (Math.hypot(start.x, start.z) * Math.hypot(after!.x, after!.z));
    expect(cosTurn).toBeLessThan(-0.99);
    expect(worst).toBeLessThan(1e-4); // measured ≈ 5e-6; 5e-3 without the curvature limit
  });

  it('conserves the polar constants through the pole passage (no jump in ṙ² − R or μ̇² − Θ)', () => {
    const p = createParticle(o);
    let worst = 0;
    for (let t = 1; t <= 50; t += 1) {
      p.advanceTo(t);
      const s = p.state;
      worst = Math.max(worst, Math.abs(s.mud * s.mud - particlePolarPotential(s.mu, p.constants)) / Math.max(1, p.constants.Q));
    }
    expect(worst).toBeLessThan(1e-7);
  });
});

describe('outcomes', () => {
  it('light shot straight out escapes; matter below the escape speed turns around, matter above it escapes', () => {
    const light = createParticle(input({ a: 0.5, kind: 'photon', r: 10, heading: Math.PI / 2 }));
    light.advanceTo(2000);
    expect(light.status).toBe('escaped');
    const slow = createParticle(input({ a: 0, r: 10, speed: 0.4, heading: Math.PI / 2 }));
    slow.advanceTo(3000);
    expect(['flying', 'captured']).toContain(slow.status);
    expect(slow.rMax, 'turning point of a radial throw: E² = 1 − 2/r_max').toBeCloseTo(2 / (1 - slow.constants.E ** 2), 3);
    const fast = createParticle(input({ a: 0, r: 10, speed: 0.5, heading: Math.PI / 2 }));
    fast.advanceTo(3000);
    expect(fast.status).toBe('escaped');
  });

  it('the horizon of a fast spin is smaller and a particle can pass the Schwarzschild horizon radius without being captured', () => {
    expect(outerHorizonRadius(0.998)).toBeLessThan(1.07);
    const p = createParticle(input({ a: 0.998, r: 3, speed: circularSpeed(3, 0.998) }));
    p.advanceTo(300);
    expect(p.status).toBe('flying');
  });
});
