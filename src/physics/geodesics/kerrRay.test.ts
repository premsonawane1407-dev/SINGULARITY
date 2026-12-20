import { describe, expect, it } from 'vitest';
import { orbitPosition, degToRad } from '../../camera/orbitMath';
import { viewRayDirection } from '../../camera/viewRay';
import { polarPotential, radialPotential } from '../calculations/Kerr';
import { traceKerrHamiltonian } from './kerrHamiltonianReference';
import { kerrInitialState, kerrObserver, kerrLocalDirection, traceKerrRay } from './kerrRay';
import { traceRay, type Vec3 } from './schwarzschildRay';

const FOV_DEG = 45;
const TAN_HALF = Math.tan(degToRad(FOV_DEG / 2));

interface View {
  distance: number;
  polar: number;
  azimuth: number;
}

/** A grid of view rays for a camera looking at the hole; returns camera position and unit directions. */
function viewRays(view: View, nx: number, ny: number, width = 160, height = 100) {
  const camera = { ...view, shiftX: 0, shiftY: 0 };
  const camPos = orbitPosition(camera);
  const dirs: Vec3[] = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const px = Math.floor(((i + 0.5) / nx) * width);
      const py = Math.floor(((j + 0.5) / ny) * height);
      dirs.push(viewRayDirection(px, py, { width, height, tanHalfFov: TAN_HALF, camera }));
    }
  }
  return { camPos, dirs };
}

/** Angle between unit vectors, accurate for tiny angles (acos of a dot product is not: it bottoms out at 1.5e-8). */
const angleBetween = (a: Vec3, b: Vec3) => {
  const c = { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
  return Math.atan2(Math.hypot(c.x, c.y, c.z), a.x * b.x + a.y * b.y + a.z * b.z);
};
const wrap = (x: number) => x - 2 * Math.PI * Math.floor((x + Math.PI) / (2 * Math.PI));

describe('the observer map: local view direction → constants of motion', () => {
  it('gives ṙ² = R(r) and μ̇² = Θμ(μ) at the camera for every direction, spin and place (checks the tetrad, E_loc, λ and η together)', () => {
    for (const a of [-0.998, -0.5, 0, 0.3, 0.9, 0.998]) {
      for (const view of [
        { distance: 6, polar: 1.2, azimuth: 0.4 },
        { distance: 40, polar: 0.2, azimuth: 2 },
        { distance: 100, polar: 1.9, azimuth: -1 },
        { distance: 3.2, polar: Math.PI / 2, azimuth: 0 },
      ]) {
        const { camPos, dirs } = viewRays(view, 9, 7);
        const obs = kerrObserver(camPos);
        for (const dir of dirs) {
          const s = kerrInitialState(obs, dir, a);
          const R = radialPotential(s.r, a, s.lambda, s.eta);
          const Th = polarPotential(s.mu, a, s.lambda, s.eta);
          expect(s.rDot * s.rDot / Math.max(R, 1e-9) - 1, `ṙ², a = ${a}`).toBeCloseTo(0, 8);
          expect(Math.abs(s.muDot * s.muDot - Th), `μ̇², a = ${a}`).toBeLessThan(1e-9 * (1 + Math.abs(Th)));
        }
      }
    }
  });

  it('is inverted exactly by kerrLocalDirection', () => {
    const a = 0.9;
    const { camPos, dirs } = viewRays({ distance: 25, polar: 1.0, azimuth: 0.7 }, 7, 5);
    const obs = kerrObserver(camPos);
    for (const dir of dirs) {
      const s = kerrInitialState(obs, dir, a);
      const back = kerrLocalDirection(s.r, s.mu, s.phi, s.rDot, s.muDot, a, s.lambda);
      expect(angleBetween(back, dir)).toBeLessThan(1e-9);
    }
  });

  it('reproduces the Schwarzschild constants at a = 0: b = √(η + λ²) and the sign of λ = L_y/E match the Binet tracer', () => {
    const { camPos, dirs } = viewRays({ distance: 30, polar: 1.1, azimuth: 0.6 }, 9, 6);
    for (const dir of dirs) {
      const old = traceRay({ camPos, dir, diskInner: 6, diskOuter: 30, maxSteps: 2000 });
      const kerr = traceKerrRay({ camPos, dir, spin: 0, diskInner: 6, diskOuter: 30, maxSteps: 2000 });
      expect(kerr.impactParameter).toBeCloseTo(old.impactParameter, 9);
      const first = old.crossings[0];
      if (first) expect(kerr.lambda).toBeCloseTo(first.lambda, 9);
    }
  });
});

describe('Kerr tracer at a = 0 against the independent Binet (Schwarzschild) tracer', () => {
  it('agrees on capture, escape, deflection and every disk crossing (radius, azimuth)', () => {
    let worstDefl = 0;
    let worstR = 0;
    let worstAz = 0;
    let compared = 0;
    for (const view of [
      { distance: 40, polar: 1.3, azimuth: 0 },
      { distance: 12, polar: 0.7, azimuth: 2.2 },
      { distance: 80, polar: 1.5, azimuth: 1 },
    ]) {
      const { camPos, dirs } = viewRays(view, 24, 15);
      for (const dir of dirs) {
        const old = traceRay({ camPos, dir, diskInner: 6, diskOuter: 30, maxSteps: 3000, dphiMax: 0.01 });
        const kerr = traceKerrRay({ camPos, dir, spin: 0, diskInner: 6, diskOuter: 30, maxSteps: 6000, angleStep: 0.01 });
        // skip rays that wind around the photon sphere: both tracers are sensitive there
        if (Math.abs(old.impactParameter / (3 * Math.sqrt(3)) - 1) < 0.01) continue;
        expect(kerr.status).toBe(old.status);
        if (old.status === 'escaped' && kerr.status === 'escaped') {
          worstDefl = Math.max(worstDefl, Math.abs(kerr.deflection! - old.deflection!));
        }
        // compare crossings in the part of the disk plane that both resolve: radius between 3 and 60
        // (the Kerr tracer stops 0.02 M outside the horizon, so crossings inside r = 2.1 are not compared)
        const o = old.crossings.filter((c) => c.radius < 60 && c.radius > 2.1);
        const k = kerr.crossings.filter((c) => c.radius < 60 && c.radius > 2.1);
        expect(k.length).toBe(o.length);
        for (let i = 0; i < Math.min(o.length, k.length); i++) {
          worstR = Math.max(worstR, Math.abs(k[i]!.radius - o[i]!.radius) / o[i]!.radius);
          worstAz = Math.max(worstAz, Math.abs(wrap(k[i]!.azimuth - o[i]!.azimuth)));
        }
        compared += 1;
      }
    }
    expect(compared).toBeGreaterThan(500);
    console.log(`a = 0 vs Binet: ${compared} rays, worst deflection ${worstDefl.toExponential(2)} rad, worst relative radius ${worstR.toExponential(2)}, worst azimuth ${worstAz.toExponential(2)} rad`);
    expect(worstDefl).toBeLessThan(3e-5); // measured 7e-6
    expect(worstR).toBeLessThan(1e-7); // measured 2e-9
    expect(worstAz).toBeLessThan(5e-6); // measured 1.4e-6 (7e-8 with azimuthStep 0.05; the coarser azimuth step costs a little at the poles)
  });
});

describe('Kerr tracer against an independent Hamiltonian integration (V-14)', () => {
  const cases: Array<{ a: number; view: View }> = [
    { a: 0.5, view: { distance: 40, polar: 1.2, azimuth: 0.3 } },
    { a: 0.9, view: { distance: 30, polar: 1.4, azimuth: 2.0 } },
    { a: 0.998, view: { distance: 40, polar: 1.1, azimuth: 4.0 } },
    { a: -0.9, view: { distance: 25, polar: 1.5, azimuth: 1.0 } },
    { a: 0.9, view: { distance: 12, polar: 0.9, azimuth: 0.0 } },
  ];

  it('the reference itself is null (H = 0), has p_t = 1 and conserves Carter\u2019s constant', () => {
    for (const { a, view } of cases) {
      const { camPos, dirs } = viewRays(view, 5, 4);
      for (const dir of dirs) {
        let ref;
        try {
          ref = traceKerrHamiltonian(camPos, dir, a);
        } catch {
          continue; // passes over the spin axis, where Boyer–Lindquist θ is singular
        }
        expect(ref.startNullness, `a = ${a}`).toBeLessThan(1e-12);
        expect(ref.maxNullness).toBeLessThan(1e-6); // numerical ∂H/∂r near the horizon limits this, not the integrator
        expect(ref.carterMax - ref.carterMin).toBeLessThan(1e-7 * (1 + Math.abs(ref.carterMax)));
      }
    }
  });

  it('agrees on the outcome, the exit direction and the disk crossings', () => {
    let worstExit = 0;
    let worstR = 0;
    let worstAz = 0;
    let compared = 0;
    let crossingsCompared = 0;
    for (const { a, view } of cases) {
      const { camPos, dirs } = viewRays(view, 14, 9);
      for (const dir of dirs) {
        let ref;
        try {
          ref = traceKerrHamiltonian(camPos, dir, a, 1e4); // the far exit (r = 10⁴ M) is as good as infinity
        } catch {
          continue; // passes close to the spin axis: the reference's coordinates break down there
        }
        const k = traceKerrRay({ camPos, dir, spin: a, diskInner: 1, diskOuter: 1000, maxSteps: 6000 });
        if (ref.status === 'unresolved' || k.status === 'unresolved') continue;
        expect(k.status, `a = ${a}`).toBe(ref.status);
        if (ref.status === 'escaped') {
          worstExit = Math.max(worstExit, angleBetween(k.exitDir!, ref.exitDir!));
        }
        const rc = ref.crossings.filter((c) => c.radius < 90);
        const kc = k.crossings.filter((c) => c.radius < 90);
        expect(kc.length, `a = ${a}: number of plane crossings`).toBe(rc.length);
        for (let i = 0; i < rc.length; i++) {
          worstR = Math.max(worstR, Math.abs(kc[i]!.radius - rc[i]!.radius) / rc[i]!.radius);
          worstAz = Math.max(worstAz, Math.abs(wrap(kc[i]!.azimuth - rc[i]!.azimuth)));
          crossingsCompared += 1;
        }
        compared += 1;
      }
    }
    console.log(`Kerr vs Hamiltonian: ${compared} rays, ${crossingsCompared} crossings, worst exit direction ${worstExit.toExponential(2)} rad, worst relative radius ${worstR.toExponential(2)}, worst azimuth ${worstAz.toExponential(2)} rad`);
    expect(compared).toBeGreaterThan(300);
    expect(crossingsCompared).toBeGreaterThan(100);
    expect(worstExit).toBeLessThan(1.5e-4); // measured 3e-5 (a pixel is 9e-4 rad)
    expect(worstR).toBeLessThan(1e-5); // measured 1.4e-6
    expect(worstAz).toBeLessThan(3e-4); // measured 8e-5
  }, 120_000);
});

describe('conservation and convergence of the production tracer', () => {
  it('keeps ṙ² = R(r) and μ̇² = Θμ(μ) along the path (drift ≤ 1e-6 relative to the largest term)', () => {
    for (const a of [0.9, -0.5]) {
      const { camPos, dirs } = viewRays({ distance: 30, polar: 1.2, azimuth: 0.4 }, 10, 6);
      for (const dir of dirs) {
        const k = traceKerrRay({ camPos, dir, spin: a, diskInner: 1, diskOuter: 100, maxSteps: 4000 });
        if (k.status === 'unresolved') continue;
        const { r, rDot, mu, muDot } = k.final;
        const R = radialPotential(r, a, k.lambda, k.eta);
        const Th = polarPotential(mu, a, k.lambda, k.eta);
        const scaleR = r ** 4 + Math.abs(R);
        expect(Math.abs(rDot * rDot - R) / scaleR, `a = ${a}: radial`).toBeLessThan(1e-6); // measured 1e-7, worst for rays captured near the horizon
        expect(Math.abs(muDot * muDot - Th), `a = ${a}: polar`).toBeLessThan(1e-7 * (k.eta + k.lambda ** 2 + 1)); // relative to the size of the terms (measured 1e-8)
      }
    }
  });

  it('is converged: halving every step changes crossings and exit directions by < 3e-5 (a pixel is 9e-4 rad)', () => {
    let worst = 0;
    for (const a of [0.9, 0.998, -0.9]) {
      const { camPos, dirs } = viewRays({ distance: 40, polar: 1.3, azimuth: 1.1 }, 12, 8);
      for (const dir of dirs) {
        const base = traceKerrRay({ camPos, dir, spin: a, diskInner: 1, diskOuter: 100, maxSteps: 4000 });
        const fine = traceKerrRay({ camPos, dir, spin: a, diskInner: 1, diskOuter: 100, maxSteps: 12000, angleStep: 0.025, radialFraction: 0.125 });
        if (base.status !== 'escaped' || fine.status !== 'escaped') continue;
        if (base.crossings.length !== fine.crossings.length) continue; // a grazing ray; counted separately by the next tests
        worst = Math.max(worst, angleBetween(base.exitDir!, fine.exitDir!));
        base.crossings.forEach((c, i) => {
          worst = Math.max(worst, Math.abs(c.radius - fine.crossings[i]!.radius) / c.radius);
        });
      }
    }
    console.log(`step-halving change: ${worst.toExponential(2)}`);
    expect(worst).toBeLessThan(3e-5); // measured 5e-6
  });

  it('a ray in the equatorial plane never leaves it (no spurious crossings), and the axis is handled (no NaN)', () => {
    const camPos = { x: 30, y: 0, z: 0 };
    const eq = traceKerrRay({ camPos, dir: { x: -Math.cos(0.1), y: 0, z: Math.sin(0.1) }, spin: 0.9, diskInner: 1, diskOuter: 100, maxSteps: 3000 });
    expect(eq.crossings.length).toBe(0);
    // camera almost on the spin axis, ray towards the hole
    const axis = traceKerrRay({ camPos: { x: 0.2, y: 40, z: 0 }, dir: { x: -0.0049, y: -0.99999, z: 0 }, spin: 0.9, diskInner: 1, diskOuter: 100, maxSteps: 3000 });
    for (const c of axis.crossings) {
      expect(Number.isFinite(c.radius)).toBe(true);
      expect(Number.isFinite(c.azimuth)).toBe(true);
    }
    expect(Number.isFinite(axis.winding)).toBe(true);
  });
});

describe('rays that pass close to the spin axis (the vertical seam found in the browser)', () => {
  // Rays in (or next to) the plane through the spin axis and the camera pass within ~10⁻³ of the axis, where
  // dφ/dσ = λ/sin²θ is a narrow spike. A step sized only by the local rate can jump over it and return a random
  // azimuth; every pixel in a thin vertical strip of the picture then lights the wrong part of the disk.
  const camera = { distance: 9, polar: 0.35, azimuth: 3.1, shiftX: 0, shiftY: -4 };
  const width = 1224;
  const height = 765;
  const inputs = { width, height, tanHalfFov: TAN_HALF, camera };
  const camPos = orbitPosition(camera);
  const circ = (x: number) => ((x % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
  const firstAzimuth = (spin: number, dx: number, y: number, extra: { angleStep?: number; poleApproach?: number; azimuthStep?: number } = {}, maxSteps = 6000) => {
    const dir = viewRayDirection(width / 2 + dx, y, inputs);
    const r = traceKerrRay({ camPos, dir, spin, diskInner: 1, diskOuter: 30, maxSteps, ...extra });
    return r.crossings[0]?.azimuth;
  };
  const strip = [-6, -4.5, -3, -2, -1.5, -1, -0.5, 0.5, 1, 1.5, 2, 3, 4.5, 6];

  for (const spin of [0, 0.9]) {
    it(`the azimuth of the first disk crossing across the strip equals a ten-times-finer integration (spin ${spin})`, () => {
      let worstVsFine = 0;
      let compared = 0;
      for (const y of [120, 200, 280]) {
        for (const dx of strip) {
          const az = firstAzimuth(spin, dx, y);
          const fine = firstAzimuth(spin, dx, y, { angleStep: 0.005, poleApproach: 0.3, azimuthStep: 0.005 }, 400000);
          if (az === undefined || fine === undefined) continue;
          worstVsFine = Math.max(worstVsFine, Math.abs(circ(az - fine)));
          compared += 1;
        }
      }
      console.log(`strip, spin ${spin}: ${compared} rays, worst azimuth difference from the finer integration ${((worstVsFine * 180) / Math.PI).toFixed(2)}°`);
      expect(compared).toBeGreaterThan(30);
      expect(worstVsFine).toBeLessThan((2.5 * Math.PI) / 180); // measured ≈ 1.5° (proportional to azimuthStep)
    });

    it(`without the pole-approach limiter the same rays are wrong by up to half a turn (the test can fail) (spin ${spin})`, () => {
      let worst = 0;
      for (const dx of strip) {
        const az = firstAzimuth(spin, dx, 200, { poleApproach: 1e9 });
        const fine = firstAzimuth(spin, dx, 200, { angleStep: 0.005, poleApproach: 0.3, azimuthStep: 0.005 }, 400000);
        if (az !== undefined && fine !== undefined) worst = Math.max(worst, Math.abs(circ(az - fine)));
      }
      expect(worst).toBeGreaterThan(Math.PI / 4);
    });
  }

  it('a ray exactly in the plane of the spin axis and the camera (λ = 0 exactly) is carried over the axis like its neighbours', () => {
    // camera at azimuth 0: its φ̂ is exactly (0, 0, −1), so a direction with z = 0 has d_φ = 0 and λ = 0 exactly
    const cam = orbitPosition({ distance: 9, polar: 0.35, azimuth: 0, shiftX: 0, shiftY: 0 });
    const obs = kerrObserver(cam);
    expect(obs.triad.phi.x).toBe(0);
    expect(obs.triad.phi.z).toBe(-1);
    let compared = 0;
    for (const aim of [-0.15, -0.2, -0.25, -0.3, -0.35, -0.4, -0.5, -0.6]) {
      const toward = (offsetPhi: number): Vec3 => {
        // −r̂ turned by `aim` towards θ̂ (negative: towards the axis side, so the ray passes over the axis), plus a sideways φ̂ component
        const d = {
          x: -Math.cos(aim) * obs.triad.r.x + Math.sin(aim) * obs.triad.theta.x + offsetPhi * obs.triad.phi.x,
          y: -Math.cos(aim) * obs.triad.r.y + Math.sin(aim) * obs.triad.theta.y + offsetPhi * obs.triad.phi.y,
          z: -Math.cos(aim) * obs.triad.r.z + Math.sin(aim) * obs.triad.theta.z + offsetPhi * obs.triad.phi.z,
        };
        const n = Math.hypot(d.x, d.y, d.z);
        return { x: d.x / n, y: d.y / n, z: d.z / n };
      };
      expect(toward(0).z === 0).toBe(true);
      const az = (off: number) => traceKerrRay({ camPos: cam, dir: toward(off), spin: 0.9, diskInner: 1, diskOuter: 30, maxSteps: 6000 }).crossings[0]?.azimuth;
      const exact = az(0);
      const plus = az(2e-4);
      const minus = az(-2e-4);
      if (exact === undefined || plus === undefined || minus === undefined) continue; // this aim does not reach the disk
      expect(Math.abs(circ(exact - plus)), `aim ${aim}: exact vs +offset`).toBeLessThan((3 * Math.PI) / 180);
      expect(Math.abs(circ(exact - minus)), `aim ${aim}: exact vs −offset`).toBeLessThan((3 * Math.PI) / 180);
      compared += 1;
    }
    expect(compared).toBeGreaterThanOrEqual(2);
  });
});
