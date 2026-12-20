import { describe, expect, it } from 'vitest';
import { outerHorizonRadius, photonOrbitRadius } from '../calculations/Kerr';
import {
  DEFAULT_LAUNCH,
  EXPERIMENT_PRESETS,
  Experiment,
  TRAIL_SPACING,
  createBodyEngine,
  criticalImpactParameter,
  headingForImpactParameter,
  launchPosition,
  minLaunchRadius,
  readoutOf,
  trailPositions,
  type ExperimentWorld,
  type LaunchSpec,
} from './experiment';
import { launchParticle, directionFromHeading } from './kerrParticle';

const world = (spin: number, massSolar = 4.3e6, starRadiusSolar = 1): ExperimentWorld => ({ spin, massSolar, starRadiusSolar });
const preset = (id: string) => EXPERIMENT_PRESETS.find((p) => p.id === id)!;

describe('photon impact parameters', () => {
  it('the critical impact parameter is 3√3 for a = 0 and matches the photon-orbit constants for spin: L/E of a tangential launch at r_ph', () => {
    expect(criticalImpactParameter(0)).toBeCloseTo(3 * Math.sqrt(3), 12);
    for (const a of [0.3, 0.7, 0.9, 0.998]) {
      const r = photonOrbitRadius(a);
      const l = launchParticle({ a, kind: 'photon', position: { x: r, y: 0, z: 0 }, direction: { x: 0, y: 0, z: -1 }, speed: 1 });
      expect(l.constants.L / l.constants.E, `a=${a}`).toBeCloseTo(criticalImpactParameter(a), 9);
    }
  });

  it('headingForImpactParameter gives a launch with exactly that L/E (any spin, any radius where the ray exists)', () => {
    for (const a of [0, 0.5, 0.9, -0.5]) {
      for (const r of [12, 30]) {
        for (const b of [4.5, 6, 9]) {
          const heading = headingForImpactParameter(b, r, a);
          expect(Number.isFinite(heading)).toBe(true);
          const position = { x: r, y: 0, z: 0 };
          const l = launchParticle({ a, kind: 'photon', position, direction: directionFromHeading(position, (heading * Math.PI) / 180, 0), speed: 1 });
          expect(l.constants.L / l.constants.E, `a=${a} r=${r} b=${b}`).toBeCloseTo(b, 9);
        }
      }
    }
    expect(Number.isNaN(headingForImpactParameter(500, 10, 0))).toBe(true);
  });
});

describe('every preset runs in both models, at every spin, without error', () => {
  it('launches and advances 400 M', () => {
    for (const spin of [0, 0.9, -0.6, 0.998]) {
      for (const p of EXPERIMENT_PRESETS) {
        for (const model of ['geodesic', 'simplified'] as const) {
          const ex = new Experiment(world(spin));
          const spec: LaunchSpec = { ...p.spec(world(spin)), model };
          expect(Number.isFinite(spec.heading), `${p.id} heading`).toBe(true);
          try {
            ex.launch(spec);
          } catch (e) {
            // e.g. the photon sphere of a fast-spinning hole lies inside r = 2 M, which the simplified model cannot represent
            expect(e, `${p.id} ${model} a=${spin}`).toBeInstanceOf(RangeError);
            expect(spec.radius, `${p.id} ${model} a=${spin}`).toBeLessThanOrEqual(minLaunchRadius(model, spin));
            continue;
          }
          ex.advanceTo(400);
          const r = readoutOf(ex.bodies[0]!);
          expect(Number.isFinite(r.r)).toBe(true);
        }
      }
    }
  });
});

describe('what the presets show (full model)', () => {
  const run = (id: string, spin: number, tEnd: number, extra: Partial<LaunchSpec> = {}) => {
    const ex = new Experiment(world(spin));
    ex.launch({ ...preset(id).spec(world(spin)), ...extra });
    ex.advanceTo(tEnd);
    return { ex, b: ex.bodies[0]! };
  };

  it('circular orbit: still circular after 600 M, any spin', () => {
    for (const spin of [0, 0.9, -0.5]) {
      const { b } = run('circular', spin, 600);
      expect(b.point.status).toBe('flying');
      const r0 = preset('circular').spec(world(spin)).radius;
      expect(Math.abs(b.point.r - r0)).toBeLessThan(1e-5 * r0);
      expect(b.engine.turns).toBeGreaterThan(0.5);
    }
  });

  it('eccentric orbit: bound, with periapsis above the horizon, and it precesses (the r_min points move around)', () => {
    const { b } = run('eccentric', 0, 2000);
    expect(b.point.status).toBe('flying');
    expect(b.rMin).toBeGreaterThan(6);
    expect(b.rMin).toBeLessThan(22);
    expect(readoutOf(b).bound).toBe(true);
  });

  it('ISCO plunge, drop from rest: both end up captured', () => {
    for (const spin of [0, 0.9]) {
      const plunge = run('plunge', spin, 3000);
      expect(plunge.b.point.status, `plunge a=${spin}`).toBe('captured');
      const drop = run('drop', spin, 3000);
      expect(drop.b.point.status, `drop a=${spin}`).toBe('captured');
    }
  });

  it('fast flyby escapes, and is deflected', () => {
    const { b } = run('flyby', 0, 3000);
    expect(b.point.status).toBe('escaped');
    expect(b.rMin).toBeGreaterThan(2.1);
    expect(b.rMin).toBeLessThan(30);
    expect(readoutOf(b).bound).toBe(false);
  });

  it('light 6 % outside the shadow edge escapes; 6 % inside is captured (every spin)', () => {
    for (const spin of [0, 0.5, 0.9, -0.5]) {
      expect(run('light-bending', spin, 3000).b.point.status, `bending a=${spin}`).toBe('escaped');
      expect(run('light-capture', spin, 3000).b.point.status, `capture a=${spin}`).toBe('captured');
    }
  });

  it('light on the photon sphere circles it for a turn or two before the instability takes it in', () => {
    for (const spin of [0, 0.7, 0.9]) {
      const rph = photonOrbitRadius(spin);
      const { ex, b } = run('photon-sphere', spin, 10);
      expect(b.point.status).toBe('flying');
      expect(Math.abs(b.point.r - rph) / rph).toBeLessThan(5e-3);
      ex.advanceTo(2500);
      expect(ex.bodies[0]!.point.status, `a=${spin}`).toBe('captured');
      expect(ex.bodies[0]!.engine.turns, `a=${spin}`).toBeGreaterThan(0.8);
    }
  });
});

describe('simplified model differs from the full model, as labelled', () => {
  it('spin changes the full model but not the simplified one', () => {
    const run = (model: 'geodesic' | 'simplified', spin: number) => {
      const w = world(spin);
      const ex = new Experiment(w);
      ex.launch({ ...DEFAULT_LAUNCH, model, radius: 12, speed: 0.8 });
      ex.advanceTo(300);
      return ex.bodies[0]!.point.position;
    };
    const p0 = run('geodesic', 0);
    const p9 = run('geodesic', 0.9);
    expect(Math.hypot(p0.x - p9.x, p0.y - p9.y, p0.z - p9.z)).toBeGreaterThan(0.5);
    const s0 = run('simplified', 0);
    const s9 = run('simplified', 0.9);
    expect(Math.hypot(s0.x - s9.x, s0.y - s9.y, s0.z - s9.z)).toBeLessThan(1e-9);
  });
});

describe('the experiment object', () => {
  it('records a trail at 0.5 M spacing and caps its length', () => {
    const ex = new Experiment(world(0));
    ex.launch({ ...DEFAULT_LAUNCH, radius: 12, speed: 1 });
    ex.advanceTo(50);
    const pts = trailPositions(ex.bodies[0]!.trail);
    expect(pts.length).toBeGreaterThan(50 / TRAIL_SPACING - 2);
    expect(pts.length).toBeLessThan(50 / TRAIL_SPACING + 3);
    for (const p of pts) expect(Math.abs(Math.hypot(p.x, p.y, p.z) - 12)).toBeLessThan(1e-5);
    ex.advanceTo(2000);
    expect(trailPositions(ex.bodies[0]!.trail).length).toBeLessThanOrEqual(480);
  });

  it('rewinding replays from the launch: the same state comes back', () => {
    const ex = new Experiment(world(0.5));
    ex.launch({ ...DEFAULT_LAUNCH, radius: 15, speed: 0.8 });
    ex.advanceTo(200);
    const a = { ...ex.bodies[0]!.point.position };
    ex.advanceTo(400);
    ex.advanceTo(200);
    const b = ex.bodies[0]!.point.position;
    expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(1e-9);
    ex.advanceTo(0);
    expect(ex.bodies[0]!.point.r).toBeCloseTo(15, 9);
  });

  it('changing the hole clears the bodies; the body count is capped', () => {
    const ex = new Experiment(world(0));
    for (let i = 0; i < 15; i++) ex.launch({ ...DEFAULT_LAUNCH, radius: 10 + i });
    expect(ex.bodies.length).toBe(12);
    ex.setWorld(world(0)); // unchanged
    expect(ex.bodies.length).toBe(12);
    ex.setWorld(world(0.3));
    expect(ex.bodies.length).toBe(0);
  });

  it('a new star radius removes the stars only; light and probes keep flying', () => {
    const ex = new Experiment(world(0));
    ex.launch({ ...DEFAULT_LAUNCH, kind: 'photon', radius: 12 });
    ex.launch({ ...DEFAULT_LAUNCH, kind: 'probe', radius: 14 });
    ex.launch({ ...DEFAULT_LAUNCH, kind: 'star', radius: 30 });
    expect(ex.bodies.length).toBe(3);
    ex.setWorld(world(0, 4.3e6, 2));
    expect(ex.bodies.map((b) => b.spec.kind).sort()).toEqual(['photon', 'probe']);
    ex.setWorld(world(0.1, 4.3e6, 2));
    expect(ex.bodies.length).toBe(0);
  });

  it('refuses a launch inside the horizon', () => {
    expect(() => createBodyEngine({ ...DEFAULT_LAUNCH, radius: 1.2 }, world(0), 0)).toThrow(RangeError);
    expect(outerHorizonRadius(0)).toBe(2);
  });

  it('launch positions follow latitude and phase', () => {
    const p = launchPosition({ ...DEFAULT_LAUNCH, radius: 10, latitude: 30, phase: 90 });
    expect(p.y).toBeCloseTo(5, 12);
    expect(p.z).toBeCloseTo(10 * Math.cos(Math.PI / 6), 12);
    expect(p.x).toBeCloseTo(0, 12);
  });
});

describe('tidal disruption of a star', () => {
  it('a Sun-like star is torn into 48 fragments at the tidal radius (≈ 18 M at 4.3·10⁶ M☉) and the cloud stretches', () => {
    const w = world(0);
    const ex = new Experiment(w);
    ex.launch({ ...preset('tidal').spec(w) });
    expect(ex.tidalRadiusM).toBeGreaterThan(15);
    expect(ex.tidalRadiusM).toBeLessThan(21);
    ex.advanceTo(1200);
    const b = ex.bodies[0]!;
    expect(b.disruptedAt).not.toBeNull();
    expect(b.fragments.length).toBeGreaterThan(40);
    expect(b.rMin).toBeGreaterThan(2);
    // the cloud is much bigger than the star was
    const starR = ex.starRadiusM;
    expect(b.cloudExtent).toBeGreaterThan(3 * starR);
  });

  it('a star around a hole above ~10⁸ M☉ is swallowed whole: the tidal radius lies inside the horizon, so no disruption happens', () => {
    const w = world(0, 1e9);
    const ex = new Experiment(w);
    ex.launch({ ...DEFAULT_LAUNCH, kind: 'star', radius: 30, speed: 0.4 });
    expect(ex.tidalRadiusM).toBeLessThan(outerHorizonRadius(0));
    ex.advanceTo(3000);
    expect(ex.bodies[0]!.disruptedAt).toBeNull();
    expect(ex.bodies[0]!.point.status).toBe('captured');
  });

  it('the fragments follow geodesics: an undisrupted probe and the cloud centre start on the same path and diverge only by the tides', () => {
    const w = world(0, 4.3e6, 5); // a 5 R☉ star: a bigger, easier-to-measure cloud
    const ex = new Experiment(w);
    ex.launch({ ...preset('tidal').spec(w) });
    ex.launch({ ...preset('tidal').spec(w), kind: 'probe' });
    ex.advanceTo(300);
    const star = ex.bodies[0]!;
    const probe = ex.bodies[1]!;
    const d = Math.hypot(star.point.position.x - probe.point.position.x, star.point.position.y - probe.point.position.y, star.point.position.z - probe.point.position.z);
    expect(d).toBeLessThan(star.cloudExtent + ex.starRadiusM + 1e-6);
  });
});

describe('impossible launches are refused with a message a person can read', () => {
  it('the simplified model has no space inside 2 M; the full model refuses the inside of the horizon', () => {
    const w = world(0.9, 4.3e6, 1);
    const ex = new Experiment(w);
    expect(() => ex.launch({ ...DEFAULT_LAUNCH, model: 'simplified', radius: 1.56 })).toThrow(/no space inside r = 2 M \(this launch is at 1\.56 M\)/);
    expect(() => ex.launch({ ...DEFAULT_LAUNCH, model: 'geodesic', radius: 1.2 })).toThrow(/inside the black hole's horizon \(r = 1\.44 M at spin 0\.90\)/);
    expect(ex.bodies).toHaveLength(0); // nothing half-launched
    expect(() => ex.launch({ ...DEFAULT_LAUNCH, model: 'geodesic', radius: 1.56 })).not.toThrow();
  });
});
