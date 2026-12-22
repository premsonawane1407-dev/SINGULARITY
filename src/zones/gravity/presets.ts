/** Starting arrangements. Each is balanced so that the centre of mass rests at the origin. */
import { G, centreOfMass, circularSpeed, makeBody, type Body } from './nbody';

export type PresetId = 'sol' | 'binary' | 'slingshot' | 'trojans' | 'eight';

export interface Preset {
  id: PresetId;
  name: string;
  hint: string;
  /** Half-height of the view in world units. */
  extent: number;
}

export const PRESETS: readonly Preset[] = [
  { id: 'sol', name: 'Sol-like', hint: 'Drag from empty space to launch. The arrow is the velocity.', extent: 470 },
  { id: 'binary', name: 'Binary', hint: 'A planet can circle two stars, if it stays well outside them.', extent: 520 },
  { id: 'slingshot', name: 'Slingshot', hint: 'Launch a probe so that it passes just behind the moving giant.', extent: 430 },
  { id: 'trojans', name: 'Trojans', hint: 'Probes 60° ahead of and behind a giant keep pace with it.', extent: 370 },
  { id: 'eight', name: 'Figure eight', hint: 'Three equal stars chasing one another along one curve.', extent: 270 },
];

export const EIGHT_L = 180;
export const EIGHT_MASS = 1e6;
export const EIGHT_PERIOD = 6.32591398 * Math.sqrt(EIGHT_L ** 3 / (G * EIGHT_MASS));
export const TROJAN = { star: 2e6, giant: 4e4, separation: 260 } as const;
export const TROJAN_PERIOD = (Math.PI * 2) / Math.sqrt((G * (TROJAN.star + TROJAN.giant)) / TROJAN.separation ** 3);

/** Counter-clockwise on screen, at distance r and angle a (degrees, mathematical sense), around mass m. */
function orbiter(id: number, kind: 'planet' | 'giant' | 'probe', m: number, r: number, a: number): Body {
  const t = (a * Math.PI) / 180;
  const v = circularSpeed(m, r);
  return makeBody(id, kind, r * Math.cos(t), -r * Math.sin(t), -v * Math.sin(t), -v * Math.cos(t));
}

function balance(bodies: Body[]): Body[] {
  const c = centreOfMass(bodies)!;
  return bodies.map((b) => ({ ...b, x: b.x - c.x, y: b.y - c.y, vx: b.vx - c.vx, vy: b.vy - c.vy }));
}

export function preset(id: PresetId): Body[] {
  switch (id) {
    case 'sol':
      return balance([makeBody(1, 'star', 0, 0), orbiter(2, 'planet', 2e6, 180, 20), orbiter(3, 'giant', 2e6, 360, 205)]);
    case 'binary': {
      const separation = 160;
      const v = Math.sqrt((G * 2e6) / separation) / 2;
      return balance([makeBody(1, 'star', -separation / 2, 0, 0, v, 1e6), makeBody(2, 'star', separation / 2, 0, 0, -v, 1e6), orbiter(3, 'planet', 2e6, 420, 90)]);
    }
    case 'slingshot':
      return balance([makeBody(1, 'star', 0, 0), orbiter(2, 'giant', 2e6, 300, 30)]);
    case 'trojans': {
      const { star, giant, separation: R } = TROJAN;
      const omega = Math.sqrt((G * (star + giant)) / R ** 3);
      const starX = (-R * giant) / (star + giant);
      const rotating = (bodyId: number, kind: 'star' | 'giant' | 'probe', x: number, y: number, mass?: number): Body => makeBody(bodyId, kind, x, y, omega * y, -omega * x, mass);
      const bodies = [rotating(1, 'star', starX, 0, star), rotating(2, 'giant', starX + R, 0, giant)];
      let next = 3;
      for (const lead of [60, -60]) {
        for (const offset of [-7, 0, 7]) {
          const t = ((lead + offset) * Math.PI) / 180;
          bodies.push(rotating(next++, 'probe', starX + R * Math.cos(t), -R * Math.sin(t)));
        }
      }
      return bodies;
    }
    case 'eight': {
      const L = EIGHT_L;
      const V = circularSpeed(EIGHT_MASS, L);
      const x = 0.97000436 * L;
      const y = -0.24308753 * L;
      const vx = -0.93240737 * V;
      const vy = -0.86473146 * V;
      return [makeBody(1, 'star', x, y, -vx / 2, -vy / 2, EIGHT_MASS), makeBody(2, 'star', -x, -y, -vx / 2, -vy / 2, EIGHT_MASS), makeBody(3, 'star', 0, 0, vx, vy, EIGHT_MASS)];
    }
  }
}
