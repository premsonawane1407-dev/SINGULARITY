/** Physical data of the Sun and planets (rounded from NASA's planetary fact sheets), their look and their note. */
import type { PlanetId } from '../../progress/save';

export type BodyId = 'sun' | PlanetId;

export interface BodyData {
  id: BodyId;
  name: string;
  kind: string;
  radiusKm: number;
  massKg: number;
  /** One turn about the axis, hours (negative: backwards). */
  rotationHours: number;
  /** One orbit of the Sun, days (0 for the Sun). */
  yearDays: number;
  meanTempC: number;
  tiltDeg: number;
  /** Two surface colours (linear use in the shader). */
  colours: readonly [string, string];
  /** The note it sounds, Hz: quick inner worlds are high, slow outer ones low. */
  note: number;
  blurb: string;
}

export const BODIES: Record<BodyId, BodyData> = {
  sun: { id: 'sun', name: 'Sun', kind: 'G-type star', radiusKm: 695_700, massKg: 1.989e30, rotationHours: 609.1, yearDays: 0, meanTempC: 5500, tiltDeg: 7.25, colours: ['#ff7a1a', '#ffe3a0'], note: 110, blurb: 'The star that holds it all together.' },
  mercury: { id: 'mercury', name: 'Mercury', kind: 'Rocky planet', radiusKm: 2439.7, massKg: 3.301e23, rotationHours: 1407.6, yearDays: 87.97, meanTempC: 167, tiltDeg: 0.03, colours: ['#6d635c', '#b7aca2'], note: 987.77, blurb: 'Small, cratered and quickest of all.' },
  venus: { id: 'venus', name: 'Venus', kind: 'Rocky planet', radiusKm: 6051.8, massKg: 4.867e24, rotationHours: -5832.5, yearDays: 224.7, meanTempC: 464, tiltDeg: 177.4, colours: ['#b98a4a', '#f1dcae'], note: 880, blurb: 'Wrapped in cloud, hot enough to melt lead.' },
  earth: { id: 'earth', name: 'Earth', kind: 'Rocky planet', radiusKm: 6371, massKg: 5.972e24, rotationHours: 23.93, yearDays: 365.26, meanTempC: 15, tiltDeg: 23.44, colours: ['#0b2f66', '#6f6b3f'], note: 783.99, blurb: 'Home.' },
  mars: { id: 'mars', name: 'Mars', kind: 'Rocky planet', radiusKm: 3389.5, massKg: 6.417e23, rotationHours: 24.62, yearDays: 686.98, meanTempC: -65, tiltDeg: 25.19, colours: ['#7a3318', '#d07c4a'], note: 659.25, blurb: 'Rust-red desert with polar ice.' },
  jupiter: { id: 'jupiter', name: 'Jupiter', kind: 'Gas giant', radiusKm: 69_911, massKg: 1.898e27, rotationHours: 9.93, yearDays: 4332.6, meanTempC: -110, tiltDeg: 3.13, colours: ['#9a6a4c', '#ead9c0'], note: 392, blurb: 'The giant, striped with storms.' },
  saturn: { id: 'saturn', name: 'Saturn', kind: 'Gas giant', radiusKm: 58_232, massKg: 5.683e26, rotationHours: 10.66, yearDays: 10_759, meanTempC: -140, tiltDeg: 26.73, colours: ['#b39258', '#eddcae'], note: 293.66, blurb: 'The ringed world.' },
  uranus: { id: 'uranus', name: 'Uranus', kind: 'Ice giant', radiusKm: 25_362, massKg: 8.681e25, rotationHours: -17.24, yearDays: 30_689, meanTempC: -195, tiltDeg: 97.77, colours: ['#7fb3b8', '#c3e2e0'], note: 220, blurb: 'Tipped on its side.' },
  neptune: { id: 'neptune', name: 'Neptune', kind: 'Ice giant', radiusKm: 24_622, massKg: 1.024e26, rotationHours: 16.11, yearDays: 60_182, meanTempC: -200, tiltDeg: 28.32, colours: ['#1d3f8f', '#5f86d0'], note: 196, blurb: 'Far, cold and windy.' },
};

export const BODY_ORDER: readonly BodyId[] = ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
