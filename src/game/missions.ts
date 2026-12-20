import { iscoRadius, outerHorizonRadius } from '../physics/calculations/Kerr';

/**
 * Missions of the pilot's game (Milestone 08, P-27): each is a start (place, velocity, tank), a world (spin, mass) and a rule that
 * reads the ship's state every frame and says how far along it is. The rules are plain functions of numbers; the physics is the
 * ship's (src/physics/flight/ship.ts). Nothing here is scripted: a mission can only be completed by flying it.
 */

export type MissionId = 'free' | 'dive' | 'isco' | 'time-debt' | 'edge';

export interface MissionStart {
  /** Distance from the hole, M. */
  r: number;
  /** Polar angle from the spin axis, degrees (90 = in the disk plane). */
  polarDeg: number;
  azimuthDeg: number;
  /** Direction of the first velocity: 0 = with the disk's rotation (prograde), 90 = straight out, −90 = straight in, 180 = retrograde. */
  headingDeg: number;
  tiltDeg: number;
  /** Speed as a multiple of the circular-orbit speed at the start. */
  speedFactor: number;
}

export interface MissionDef {
  id: MissionId;
  title: string;
  tagline: string;
  /** What the pilot is told, one short paragraph each. */
  brief: string[];
  world: { spin: number; massSolar: number };
  start: MissionStart;
  /** The tank, in rapidity (see ship.ts). */
  fuel: number;
  /** Hints shown on request. */
  hints: string[];
}

export const MISSIONS: Record<MissionId, MissionDef> = {
  free: {
    id: 'free',
    title: 'Free flight',
    tagline: 'No objective. Fly wherever you like.',
    brief: ['A spinning black hole, a glowing disk and a ship with a full tank. Nothing is asked of you.'],
    world: { spin: 0.9, massSolar: 4.3e6 },
    start: { r: 30, polarDeg: 80, azimuthDeg: 200, headingDeg: 0, tiltDeg: 0, speedFactor: 1 },
    fuel: 6,
    hints: ['Let go of the throttle and you fall on a geodesic: that is what free fall is.', 'Press T to turn towards the hole, V to turn along your velocity.'],
  },
  dive: {
    id: 'dive',
    title: 'The dive',
    tagline: 'Fall inside 5 M of the hole, then climb back out past 30 M.',
    brief: [
      'You start 40 M away, moving slower than a circular orbit needs: you fall, but your orbit only reaches 6.8 M.',
      'Slow down a little to dive inside 5 M, then climb out past 30 M. A bound orbit brings you back toward 40 M by itself; the score rewards depth and fuel left.',
    ],
    world: { spin: 0.5, massSolar: 4.3e6 },
    start: { r: 40, polarDeg: 82, azimuthDeg: 120, headingDeg: 0, tiltDeg: 0, speedFactor: 0.6 },
    fuel: 2.2,
    hints: ['Coast down: free fall costs no fuel.', 'Burn against your motion (S) while you are far out: a little speed lost there lowers the whole orbit.', 'Press X to stop completely relative to the local frame, then fall straight in.'],
  },
  isco: {
    id: 'isco',
    title: 'Park at the edge',
    tagline: 'Settle into a circular orbit at the innermost stable orbit, and stay for a full lap.',
    brief: [
      'Inside the innermost stable circular orbit no orbit lasts: matter spirals in. Right at it, a ship can just hold a circle.',
      'Circularise within 0.5 M of the ISCO (a rounder orbit than 0.4 M from top to bottom) and complete one lap.',
    ],
    world: { spin: 0.9, massSolar: 4.3e6 },
    start: { r: 14, polarDeg: 84, azimuthDeg: 40, headingDeg: 0, tiltDeg: 0, speedFactor: 1 },
    fuel: 1.6,
    hints: ['Slow down on the circle to start falling; slow down again at the lowest point to stop falling further in.', 'Prograde (with the hole) orbits reach much deeper than retrograde ones.'],
  },
  'time-debt': {
    id: 'time-debt',
    title: 'Time debt',
    tagline: 'Spend time close to a nearly maximal black hole and come back to find the universe older.',
    brief: [
      'Deep in a gravity well, your clock runs slowly. Descend below 2.6 M, stay for 12 M of your own time, then return beyond 20 M.',
      'Your score is how much more time passed outside than aboard, during the stay.',
    ],
    world: { spin: 0.998, massSolar: 4.3e6 },
    start: { r: 24, polarDeg: 84, azimuthDeg: 300, headingDeg: 0, tiltDeg: 0, speedFactor: 1 },
    fuel: 3.4,
    hints: ['Lower orbits tick slower. A prograde orbit of this nearly spinning-at-the-limit hole can go far lower than a retrograde one.', 'Every burn costs fuel for the way back, too.'],
  },
  edge: {
    id: 'edge',
    title: 'Edge of no return',
    tagline: 'Get as close to the horizon as you dare, and still make it out.',
    brief: [
      'Reach within 0.6 M of the horizon, then escape beyond 30 M.',
      'The closer you get, the more of your tank the way out takes. Your score is how close you came.',
    ],
    world: { spin: 0.5, massSolar: 4.3e6 },
    start: { r: 16, polarDeg: 84, azimuthDeg: 250, headingDeg: 0, tiltDeg: 0, speedFactor: 1 },
    fuel: 4.2,
    hints: ['A bound orbit has less than the escape energy: you must burn outwards to leave.', 'The clock of the universe runs ahead of yours the deeper you go.'],
  },
};

export const MISSION_ORDER: readonly MissionId[] = ['free', 'dive', 'isco', 'time-debt', 'edge'];

// ── progress ──────────────────────────────────────────────────────────────────────────────────────────────────

/** What a mission rule reads from the ship each frame. */
export interface ShipSnapshot {
  status: 'flying' | 'horizon' | 'lost';
  r: number;
  /** r − r₊. */
  altitude: number;
  /** Scene azimuth atan2(z, x), radians (for counting laps). */
  azimuth: number;
  /** Distant clock and the ship's own clock, M. */
  t: number;
  tau: number;
  speed: number;
  fuelFraction: number;
  /** Tidal stress across the pilot, g. */
  tideG: number;
  /** Radial range of the orbit since the last burn. */
  orbitRMin: number;
  orbitRMax: number;
}

export type MissionStatus = 'active' | 'complete' | 'failed';

export interface MissionProgress {
  status: MissionStatus;
  /** What to do now, one line. */
  objective: string;
  /** 0 … 1 over the whole mission. */
  progress: number;
  /** Set at the end. */
  score: number | null;
  /** Set at the end: what happened. */
  summary: string | null;
}

export interface MissionRunner {
  readonly def: MissionDef;
  update(s: ShipSnapshot): MissionProgress;
}

const active = (objective: string, progress: number): MissionProgress => ({ status: 'active', objective, progress, score: null, summary: null });

/** Lethal tide for a person (g across 2 m): well above anything survivable. */
export const LETHAL_TIDE_G = 200;

function endedBadly(s: ShipSnapshot, def: MissionDef): MissionProgress | null {
  if (s.tideG > LETHAL_TIDE_G) return { status: 'failed', objective: 'Torn apart by the tide.', progress: 0, score: 0, summary: `The difference in gravity across your body reached ${Math.round(s.tideG)} g.` };
  if (s.status === 'horizon') return { status: 'failed', objective: 'You crossed the event horizon.', progress: 0, score: 0, summary: `You crossed the horizon of the ${def.world.spin === 0 ? '' : 'spinning '}black hole. Nothing, not even light, comes back from there; seen from outside, you would freeze at the edge and fade.` };
  if (s.status === 'lost') return { status: 'failed', objective: 'Lost in space.', progress: 0, score: 0, summary: 'You drifted too far from the black hole.' };
  return null;
}

/** Wrapped difference of two angles. */
const dAngle = (a: number, b: number) => ((((a - b) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;

export function createMissionRunner(def: MissionDef): MissionRunner {
  const rPlus = outerHorizonRadius(def.world.spin);
  const isco = iscoRadius(def.world.spin);
  let done: MissionProgress | null = null;
  // per-mission memory
  let rMin = Infinity;
  let stage = 0;
  let lap = 0;
  let lastAz: number | null = null;
  let held = 0;
  let inT0: number | null = null;
  let inTau = 0;
  let inT = 0;
  let lastT = 0;
  let lastTau = 0;

  const finish = (p: MissionProgress): MissionProgress => {
    done = p;
    return p;
  };

  return {
    def,
    update(s: ShipSnapshot): MissionProgress {
      if (done) return done;
      rMin = Math.min(rMin, s.r);
      // free flight is forgiving about the tide, but a flight that has crossed the horizon (or is lost) is over: it must say so
      const dead = endedBadly(def.id === 'free' ? { ...s, tideG: 0 } : s, def);
      if (dead) return finish(dead);
      switch (def.id) {
        case 'free':
          return active('Fly wherever you like.', 0);
        case 'dive': {
          if (stage === 0) {
            if (s.r <= 5) stage = 1;
            return active(`Fall inside 5 M (now ${s.r.toFixed(1)} M).`, Math.min(0.5, 0.5 * (1 - (s.r - 5) / 35)));
          }
          if (s.r >= 30) {
            const score = Math.round(600 + 400 * s.fuelFraction + 60 * (5 - Math.min(rMin, 5)));
            return finish({ status: 'complete', objective: 'Back out.', progress: 1, score, summary: `Closest approach ${rMin.toFixed(1)} M, ${Math.round(s.fuelFraction * 100)} % of the fuel left.` });
          }
          return active(`Climb back out past 30 M (now ${s.r.toFixed(1)} M).`, 0.5 + 0.5 * Math.max(0, Math.min(1, (s.r - rMin) / (30 - rMin))));
        }
        case 'isco': {
          const near = Math.abs(s.r - isco) <= 0.5 && s.orbitRMax - s.orbitRMin <= 0.4;
          if (near) {
            if (lastAz !== null) lap += Math.abs(dAngle(s.azimuth, lastAz));
            held += 1;
          } else {
            lap = 0;
            held = 0;
          }
          lastAz = s.azimuth;
          if (lap >= 2 * Math.PI) {
            const score = Math.round(700 + 300 * s.fuelFraction + 100 * (1 - Math.abs(s.r - isco) / 0.5));
            return finish({ status: 'complete', objective: 'Parked.', progress: 1, score, summary: `One lap at ${s.r.toFixed(2)} M (the ISCO is ${isco.toFixed(2)} M), ${Math.round(s.fuelFraction * 100)} % of the fuel left.` });
          }
          if (near) return active(`Hold the orbit: ${Math.round((lap / (2 * Math.PI)) * 100)} % of a lap.`, 0.5 + 0.5 * (lap / (2 * Math.PI)));
          return active(`Circularise at ${isco.toFixed(2)} M (now ${s.r.toFixed(2)} M, orbit spread ${(s.orbitRMax - s.orbitRMin).toFixed(2)} M).`, Math.max(0, 0.5 * (1 - Math.abs(s.r - isco) / 12)));
        }
        case 'time-debt': {
          const dt = s.t - lastT;
          const dtau = s.tau - lastTau;
          lastT = s.t;
          lastTau = s.tau;
          if (s.r <= 2.6 && stage < 2) {
            if (inT0 === null) inT0 = s.t;
            inT += dt;
            inTau += dtau;
            if (inTau >= 12) stage = 2;
          }
          if (stage === 2 && s.r >= 20) {
            const ratio = inT / Math.max(inTau, 1e-9);
            return finish({ status: 'complete', objective: 'Home.', progress: 1, score: Math.round(100 * ratio + 200 * s.fuelFraction), summary: `${inTau.toFixed(1)} M aboard, ${inT.toFixed(1)} M outside: the universe aged ${ratio.toFixed(2)} times faster than you.` });
          }
          if (stage === 2) return active(`Return beyond 20 M (now ${s.r.toFixed(1)} M).`, 0.8);
          if (s.r <= 2.6) return active(`Stay below 2.6 M: ${inTau.toFixed(1)} of 12 M aboard.`, 0.2 + 0.6 * Math.min(1, inTau / 12));
          return active(`Descend below 2.6 M (now ${s.r.toFixed(1)} M).`, 0.2 * Math.max(0, 1 - (s.r - 2.6) / 22));
        }
        case 'edge': {
          if (stage === 0 && s.altitude <= 0.6) stage = 1;
          if (stage === 1 && s.r >= 30) {
            const depth = Math.max(0, Math.min(1, 1 - (rMin - rPlus) / 0.6));
            return finish({ status: 'complete', objective: 'Out.', progress: 1, score: Math.round(500 + 800 * depth + 200 * s.fuelFraction), summary: `Closest approach ${(rMin - rPlus).toFixed(2)} M above the horizon, ${Math.round(s.fuelFraction * 100)} % of the fuel left.` });
          }
          if (stage === 0) return active(`Get within 0.6 M of the horizon (now ${s.altitude.toFixed(2)} M).`, 0.5 * Math.max(0, 1 - (s.altitude - 0.6) / 15));
          return active(`Escape beyond 30 M (now ${s.r.toFixed(1)} M).`, 0.5 + 0.5 * Math.max(0, Math.min(1, (s.r - rMin) / (30 - rMin))));
        }
      }
    },
  };
}
