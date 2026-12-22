/**
 * Where the planets are on a given date. Source: E. M. Standish, "Keplerian Elements for Approximate Positions of the
 * Major Planets", JPL Solar System Dynamics (https://ssd.jpl.nasa.gov/planets/approx_pos.html), Table 1: elements and
 * rates with respect to the mean ecliptic and equinox of J2000, valid 1800–2050. Stated errors are a few hundred
 * arcseconds at worst (Jupiter and Saturn): far below what can be seen on this chart.
 *
 * Earth's row is the Earth–Moon barycentre. Positions are heliocentric ecliptic coordinates in astronomical units.
 */
import { PLANET_IDS, type PlanetId } from '../../progress/save';

export interface Position {
  x: number;
  y: number;
  z: number;
}

/** a (au), e, I, L, long. of perihelion, long. of ascending node (degrees), then the six rates per century. */
type Row = readonly [number, number, number, number, number, number, number, number, number, number, number, number];

export const ELEMENTS: Record<PlanetId, Row> = {
  mercury: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  venus: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
  earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
  mars: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  jupiter: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  uranus: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503, -0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
  neptune: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, 0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
};

export const J2000 = 2_451_545;
/** The span the elements were fitted over: 1800-01-01 to 2050-12-31. */
export const JD_MIN = 2_378_496.5;
export const JD_MAX = 2_470_171.5;
export const AU_KM = 149_597_870.7;
/** Seconds light needs for one astronomical unit. */
export const AU_LIGHT_SECONDS = 499.004784;

export const julianDate = (date: Date): number => date.getTime() / 86_400_000 + 2_440_587.5;
export const dateOfJulian = (jd: number): Date => new Date((jd - 2_440_587.5) * 86_400_000);
export const clampJulian = (jd: number): number => Math.min(JD_MAX, Math.max(JD_MIN, jd));

const RAD = Math.PI / 180;

/** Eccentric anomaly from the mean anomaly (both radians), by Newton's method. */
export function solveKepler(meanAnomaly: number, e: number): number {
  let E = meanAnomaly + e * Math.sin(meanAnomaly);
  for (let i = 0; i < 20; i++) {
    const step = (meanAnomaly - (E - e * Math.sin(E))) / (1 - e * Math.cos(E));
    E += step;
    if (Math.abs(step) < 1e-10) break;
  }
  return E;
}

export interface Orbit {
  a: number;
  e: number;
  /** Radians. */
  inclination: number;
  argument: number;
  node: number;
  meanAnomaly: number;
}

export function orbitAt(id: PlanetId, jd: number): Orbit {
  const T = (jd - J2000) / 36_525;
  const r = ELEMENTS[id];
  const value = (i: number) => r[i]! + r[i + 6]! * T;
  const L = value(3);
  const peri = value(4);
  const node = value(5);
  const M = ((((L - peri) % 360) + 540) % 360) - 180;
  return { a: value(0), e: value(1), inclination: value(2) * RAD, argument: (peri - node) * RAD, node: node * RAD, meanAnomaly: M * RAD };
}

/** The point of an orbit at eccentric anomaly E. */
export function pointOnOrbit(o: Orbit, E: number): Position {
  const px = o.a * (Math.cos(E) - o.e);
  const py = o.a * Math.sqrt(1 - o.e * o.e) * Math.sin(E);
  const cw = Math.cos(o.argument);
  const sw = Math.sin(o.argument);
  const cO = Math.cos(o.node);
  const sO = Math.sin(o.node);
  const cI = Math.cos(o.inclination);
  const sI = Math.sin(o.inclination);
  return {
    x: (cw * cO - sw * sO * cI) * px + (-sw * cO - cw * sO * cI) * py,
    y: (cw * sO + sw * cO * cI) * px + (-sw * sO + cw * cO * cI) * py,
    z: sw * sI * px + cw * sI * py,
  };
}

export function heliocentric(id: PlanetId, jd: number): Position {
  const o = orbitAt(id, jd);
  return pointOnOrbit(o, solveKepler(o.meanAnomaly, o.e));
}

export const distance = (a: Position, b: Position): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** How far (degrees, 0 … 180) a planet is from standing opposite the Sun as seen from Earth: 0 = in opposition. */
export function oppositionAngle(id: PlanetId, jd: number): number {
  const earth = heliocentric('earth', jd);
  const planet = heliocentric(id, jd);
  const d = (Math.atan2(planet.y, planet.x) - Math.atan2(earth.y, earth.x)) / RAD;
  return Math.abs(((((d % 360) + 540) % 360) - 180));
}

export const isPlanet = (id: string): id is PlanetId => (PLANET_IDS as readonly string[]).includes(id);
