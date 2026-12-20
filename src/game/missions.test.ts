import { describe, expect, it } from 'vitest';
import { iscoRadius } from '../physics/calculations/Kerr';
import { MISSIONS, MISSION_ORDER, createMissionRunner, type ShipSnapshot } from './missions';

const snap = (over: Partial<ShipSnapshot> = {}): ShipSnapshot => ({
  status: 'flying', r: 30, altitude: 28, azimuth: 0, t: 0, tau: 0, speed: 0.3, fuelFraction: 0.8, tideG: 0, orbitRMin: 30, orbitRMax: 30, ...over,
});

describe('missions', () => {
  it('every mission has a sane world, tank and start', () => {
    for (const id of MISSION_ORDER) {
      const m = MISSIONS[id];
      expect(m.id).toBe(id);
      expect(Math.abs(m.world.spin)).toBeLessThanOrEqual(0.998);
      expect(m.world.massSolar).toBeGreaterThan(0);
      expect(m.fuel).toBeGreaterThan(0);
      expect(m.start.r).toBeGreaterThan(3);
      expect(m.brief.length).toBeGreaterThan(0);
    }
  });

  it('the dive: needs the inside, then the outside; completes with a score that rewards fuel left', () => {
    const run = createMissionRunner(MISSIONS.dive);
    expect(run.update(snap({ r: 40 })).status).toBe('active');
    expect(run.update(snap({ r: 31 })).progress).toBeLessThan(0.5);
    expect(run.update(snap({ r: 4.5 })).progress).toBeCloseTo(0.5, 1);
    expect(run.update(snap({ r: 20 })).status).toBe('active');
    const end = run.update(snap({ r: 30.5, fuelFraction: 0.5 }));
    expect(end.status).toBe('complete');
    const other = createMissionRunner(MISSIONS.dive);
    other.update(snap({ r: 4.5 }));
    const richer = other.update(snap({ r: 31, fuelFraction: 0.9 }));
    expect(richer.score!).toBeGreaterThan(end.score!);
    // a finished mission stays finished
    expect(run.update(snap({ r: 5 }))).toBe(end);
  });

  it('crossing the horizon, being lost, or a lethal tide fails the mission (free flight ignores the tide)', () => {
    for (const id of ['dive', 'isco', 'time-debt', 'edge'] as const) {
      expect(createMissionRunner(MISSIONS[id]).update(snap({ status: 'horizon', r: 1.9, altitude: 0.01 })).status).toBe('failed');
      expect(createMissionRunner(MISSIONS[id]).update(snap({ status: 'lost', r: 401 })).status).toBe('failed');
      expect(createMissionRunner(MISSIONS[id]).update(snap({ tideG: 1e4 })).status).toBe('failed');
    }
    // free flight shrugs off the tide, but the horizon and being lost end it too
    expect(createMissionRunner(MISSIONS.free).update(snap({ tideG: 1e4 })).status).toBe('active');
    expect(createMissionRunner(MISSIONS.free).update(snap({ status: 'horizon', r: 1.9, altitude: 0.01 })).status).toBe('failed');
    expect(createMissionRunner(MISSIONS.free).update(snap({ status: 'lost', r: 401 })).status).toBe('failed');
  });

  it('the ISCO mission needs a near-circular orbit at the ISCO, for a whole lap', () => {
    const isco = iscoRadius(MISSIONS.isco.world.spin);
    const run = createMissionRunner(MISSIONS.isco);
    let last = run.update(snap({ r: 10 }));
    expect(last.status).toBe('active');
    // elliptical orbit that merely passes through the ISCO radius does not count
    for (let az = 0; az < 7; az += 0.05) last = run.update(snap({ r: isco, azimuth: az % (2 * Math.PI) - Math.PI, orbitRMin: isco - 1, orbitRMax: isco + 1 }));
    expect(last.status).toBe('active');
    // a real circle does
    for (let az = 0; az < 6.6 && last.status === 'active'; az += 0.05) last = run.update(snap({ r: isco + 0.1, azimuth: ((az + Math.PI) % (2 * Math.PI)) - Math.PI, orbitRMin: isco, orbitRMax: isco + 0.2 }));
    expect(last.status).toBe('complete');
    expect(last.score!).toBeGreaterThan(700);
  });

  it('time debt: score is the ratio of the clocks during the stay', () => {
    const run = createMissionRunner(MISSIONS['time-debt']);
    let t = 0;
    let tau = 0;
    let p = run.update(snap({ r: 24 }));
    expect(p.status).toBe('active');
    for (let i = 0; i < 130; i++) {
      t += 0.5 * 4;
      tau += 0.5;
      p = run.update(snap({ r: 2.3, t, tau }));
    }
    expect(p.status).toBe('active');
    expect(p.objective).toMatch(/20 M/);
    p = run.update(snap({ r: 21, t: t + 1, tau: tau + 1 }));
    expect(p.status).toBe('complete');
    expect(p.summary).toMatch(/4\.\d+ times/);
    expect(p.score!).toBeGreaterThan(400);
  });

  it('edge of no return: closer is worth more, and you must get out', () => {
    const near = createMissionRunner(MISSIONS.edge);
    near.update(snap({ r: 2.2, altitude: 0.35 }));
    const a = near.update(snap({ r: 31, fuelFraction: 0.3 }));
    const far = createMissionRunner(MISSIONS.edge);
    far.update(snap({ r: 2.4, altitude: 0.55 }));
    const b = far.update(snap({ r: 31, fuelFraction: 0.3 }));
    expect(a.status).toBe('complete');
    expect(b.status).toBe('complete');
    expect(a.score!).toBeGreaterThan(b.score!);
    expect(createMissionRunner(MISSIONS.edge).update(snap({ r: 31 })).status).toBe('active'); // never went in
  });
});
