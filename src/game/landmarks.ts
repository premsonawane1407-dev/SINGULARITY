import { ergosphereRadius, iscoRadius, outerHorizonRadius, photonOrbitRadius } from '../physics/calculations/Kerr';
import type { MissionStart } from './missions';

/**
 * Places the pilot passes that are worth a sentence (the "annotations" of the cinematic layer). Radii are those of the equatorial
 * plane of the chosen spin; the ergosphere is checked with the ship's own latitude. A caption appears the first time the ship goes
 * inside one, and again if it comes back out and in.
 */
export interface Landmark {
  id: 'isco' | 'photon' | 'ergosphere' | 'horizon';
  title: string;
  text: string;
  /** Radius at the equator, M. */
  radius: (spin: number) => number;
}

export const LANDMARKS: readonly Landmark[] = [
  {
    id: 'ergosphere',
    title: 'The ergosphere',
    text: 'Space itself is dragged around the hole faster than light can run against it. Nothing can stand still here.',
    radius: (a) => ergosphereRadius(a, Math.PI / 2),
  },
  {
    id: 'isco',
    title: 'Innermost stable orbit',
    text: 'Closer than this no circular orbit lasts: anything that is not pushed keeps falling in.',
    radius: (a) => iscoRadius(a),
  },
  {
    id: 'photon',
    title: 'The photon orbit',
    text: 'Light itself can circle the hole here. You can see the back of your own head, in principle, a lap later.',
    radius: (a) => photonOrbitRadius(a),
  },
  {
    id: 'horizon',
    title: 'The horizon',
    text: 'Beyond this edge nothing returns. To the universe outside you would freeze and fade.',
    radius: (a) => outerHorizonRadius(a),
  },
];

/** Tracks which landmarks the ship is inside and reports each one newly entered. */
export class LandmarkTracker {
  private inside = new Set<string>();

  constructor(private readonly spin: number) {}

  /** `mu` = cos θ of the ship, for the ergosphere's latitude dependence. Returns the landmarks entered since the last call. */
  update(r: number, mu: number): Landmark[] {
    const entered: Landmark[] = [];
    for (const l of LANDMARKS) {
      if (l.id === 'ergosphere' && Math.abs(this.spin) < 1e-3) continue; // no spin: the ergosphere is the horizon itself
      const radius = l.id === 'ergosphere' ? ergosphereRadius(this.spin, Math.acos(Math.max(-1, Math.min(1, mu)))) : l.radius(this.spin);
      const now = r < radius;
      if (now && !this.inside.has(l.id)) {
        this.inside.add(l.id);
        entered.push(l);
      } else if (!now && r > radius * 1.04) {
        this.inside.delete(l.id); // a little hysteresis so a grazing orbit does not repeat the caption
      }
    }
    return entered;
  }
}

/** The cinematic descent (Milestone 08): a ship that never fires its engine, falling past the hole with a camera that follows it. */
export interface TourDef {
  title: string;
  world: { spin: number; massSolar: number };
  start: MissionStart;
  /** M of the ship's clock per real second (a little faster than the game). */
  rate: number;
  /** The tour ends when the ship's clock (M) passes this. */
  endTau: number;
  /** Timed captions: shown when the ship's clock (M) passes `tau`. */
  captions: ReadonlyArray<{ tau: number; text: string; seconds: number }>;
}

export const TOUR: TourDef = {
  title: 'The descent',
  world: { spin: 0.9, massSolar: 4.3e6 },
  // 34 M out, a little short of the speed for a circular orbit: the free fall swings to 2.26 M (inside the innermost stable orbit of
  // 2.32 M) and climbs back out. A hair slower and it would fall in (checked in landmarks.test.ts).
  start: { r: 34, polarDeg: 80, azimuthDeg: 210, headingDeg: 0, tiltDeg: 0, speedFactor: 0.445 },
  rate: 5,
  endTau: 335,
  captions: [
    { tau: 0, text: 'You are falling. The engines are off: this is what free fall near a black hole looks like.', seconds: 6 },
    { tau: 50, text: 'The glowing ring is hot gas, orbiting at a large fraction of the speed of light. Its light is bent over the top and under the bottom of the hole.', seconds: 8 },
    { tau: 130, text: 'One side of the disk is brighter: gas moving towards you is boosted, gas moving away is dimmed.', seconds: 7 },
    { tau: 205, text: 'Your own speed now bends the sky too: the stars bunch up ahead of you and shift blue.', seconds: 7 },
    { tau: 262, text: 'Closest approach. Your clock runs slower than the clocks far away.', seconds: 6 },
  ],
};
