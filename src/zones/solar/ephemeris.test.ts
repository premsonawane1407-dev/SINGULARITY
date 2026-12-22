import { describe, expect, it } from 'vitest';
import { PLANET_IDS } from '../../progress/save';
import { J2000, dateOfJulian, distance, heliocentric, julianDate, oppositionAngle, solveKepler } from './ephemeris';

const jd = (iso: string) => julianDate(new Date(`${iso}T12:00:00Z`));
const radius = (p: { x: number; y: number; z: number }) => Math.hypot(p.x, p.y, p.z);

describe('planet positions', () => {
  it('converts dates to Julian dates and back', () => {
    expect(julianDate(new Date('2000-01-01T12:00:00Z'))).toBe(J2000);
    expect(dateOfJulian(J2000).toISOString()).toBe('2000-01-01T12:00:00.000Z');
  });

  it('solves Kepler’s equation', () => {
    for (const [M, e] of [[0.3, 0.2], [-2.9, 0.9], [3.1, 0.0167]] as const) {
      const E = solveKepler(M, e);
      expect(E - e * Math.sin(E)).toBeCloseTo(M, 9);
    }
  });

  it('keeps Earth between perihelion (early January) and aphelion (early July)', () => {
    const january = radius(heliocentric('earth', jd('2026-01-03')));
    const july = radius(heliocentric('earth', jd('2026-07-06')));
    expect(january).toBeCloseTo(0.9833, 3);
    expect(july).toBeCloseTo(1.0167, 3);
  });

  it('puts every planet between its perihelion and aphelion', () => {
    const bounds = { mercury: [0.307, 0.467], venus: [0.718, 0.729], earth: [0.983, 1.017], mars: [1.381, 1.667], jupiter: [4.95, 5.46], saturn: [9.0, 10.1], uranus: [18.2, 20.2], neptune: [29.7, 30.4] } as const;
    for (const id of PLANET_IDS) {
      for (let year = 1900; year <= 2040; year += 7) {
        const r = radius(heliocentric(id, jd(`${year}-03-15`)));
        expect(r, `${id} ${year}`).toBeGreaterThan(bounds[id][0]);
        expect(r, `${id} ${year}`).toBeLessThan(bounds[id][1]);
      }
    }
  });

  // Published opposition dates: an independent check of the whole chain.
  it.each([
    ['mars', '2022-12-08'],
    ['mars', '2025-01-16'],
    ['mars', '2027-02-19'],
    ['jupiter', '2026-01-10'],
    ['saturn', '2025-09-21'],
  ] as const)('finds %s at opposition on %s', (planet, date) => {
    expect(oppositionAngle(planet, jd(date))).toBeLessThan(1.2);
    expect(oppositionAngle(planet, jd(date) + 60)).toBeGreaterThan(10);
  });

  it('gives the close approach of Mars in August 2003', () => {
    // 0.3727 au on 27 August 2003, the closest in tens of thousands of years
    expect(distance(heliocentric('earth', jd('2003-08-27')), heliocentric('mars', jd('2003-08-27')))).toBeCloseTo(0.373, 2);
  });
});
