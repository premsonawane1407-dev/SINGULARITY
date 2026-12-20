import { describe, expect, it } from 'vitest';
import { LANDMARKS, LandmarkTracker, TOUR } from './landmarks';
import { Ship } from '../physics/flight/ship';
import { startState } from '../physics/flight/start';
import { iscoRadius, outerHorizonRadius, photonOrbitRadius } from '../physics/calculations/Kerr';

describe('landmarks', () => {
  it('radii follow the spin and are ordered ergosphere > isco ≥ photon > horizon for a prograde hole', () => {
    for (const a of [0, 0.5, 0.9, 0.998]) {
      const [ergo, isco, photon, horizon] = LANDMARKS.map((l) => l.radius(a));
      if (a > 0) expect(ergo).toBeGreaterThan(horizon!);
      else expect(ergo).toBeCloseTo(horizon!, 12);
      expect(isco).toBeCloseTo(iscoRadius(a), 12);
      expect(photon).toBeCloseTo(photonOrbitRadius(a), 12);
      expect(horizon).toBeCloseTo(outerHorizonRadius(a), 12);
      expect(isco!).toBeGreaterThanOrEqual(photon!);
      expect(photon!).toBeGreaterThan(horizon!);
    }
  });

  it('a caption fires once per entry, not every frame, and again after leaving', () => {
    const tracker = new LandmarkTracker(0);
    expect(tracker.update(20, 0)).toEqual([]);
    expect(tracker.update(5.5, 0).map((l) => l.id)).toEqual(['isco']); // ISCO of a Schwarzschild hole is 6
    expect(tracker.update(5.4, 0)).toEqual([]);
    expect(tracker.update(2.9, 0).map((l) => l.id)).toEqual(['photon']);
    expect(tracker.update(6.6, 0)).toEqual([]); // out again (past the hysteresis)
    expect(tracker.update(5.9, 0).map((l) => l.id)).toEqual(['isco']);
  });

  it('the ergosphere is deeper over the poles than at the equator for spin > 0 (it touches the horizon there)', () => {
    const equator = new LandmarkTracker(0.9);
    expect(equator.update(1.9, 0).map((l) => l.id)).toContain('ergosphere');
    const pole = new LandmarkTracker(0.9);
    expect(pole.update(1.9, 1).map((l) => l.id)).not.toContain('ergosphere');
  });

  it('the tour coasts past the hole inside the innermost stable orbit and climbs back out, without ever falling in', () => {
    const s = startState(TOUR.start, TOUR.world.spin);
    const ship = new Ship({ spin: TOUR.world.spin, fuel: 0 }, { position: s.position, beta: s.beta });
    const tracker = new LandmarkTracker(TOUR.world.spin);
    const seen = new Set<string>();
    let periapsisTau = 0;
    let lowest = Infinity;
    for (let T = 1; T < 600 && ship.status === 'flying' && ship.tau < TOUR.endTau + 40; T += 0.5) {
      ship.advanceTo(T);
      for (const l of tracker.update(ship.r, ship.mu)) seen.add(l.id);
      if (ship.r < lowest) {
        lowest = ship.r;
        periapsisTau = ship.tau;
      }
    }
    expect(ship.status).toBe('flying');
    expect(lowest).toBeGreaterThan(2.0);
    expect(lowest).toBeLessThan(2.32);
    expect(seen.has('isco')).toBe(true);
    expect(periapsisTau).toBeGreaterThan(TOUR.captions[TOUR.captions.length - 1]!.tau - 10);
    expect(periapsisTau).toBeLessThan(TOUR.endTau);
    expect(ship.r).toBeGreaterThan(lowest + 5); // on its way out when the tour ends
  });

  it('the tour starts inside the world limits and its captions are in time order', () => {
    expect(Math.abs(TOUR.world.spin)).toBeLessThanOrEqual(0.998);
    for (let i = 1; i < TOUR.captions.length; i++) expect(TOUR.captions[i]!.tau).toBeGreaterThan(TOUR.captions[i - 1]!.tau);
  });
});
