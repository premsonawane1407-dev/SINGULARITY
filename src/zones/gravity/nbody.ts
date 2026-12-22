/**
 * Newtonian gravity in a plane, with G = 1: velocity Verlet, the step chosen from the closest encounter. Bodies that
 * touch merge and keep their momentum. Screen coordinates: x to the right, y down.
 */
export const G = 1;

export type Kind = 'probe' | 'planet' | 'giant' | 'star';

export const KINDS: Record<Kind, { name: string; mass: number; radius: number }> = {
  probe: { name: 'Probe', mass: 1e-3, radius: 3 },
  planet: { name: 'Planet', mass: 2e3, radius: 7 },
  giant: { name: 'Giant', mass: 4e4, radius: 13 },
  star: { name: 'Star', mass: 2e6, radius: 26 },
};

export interface Body {
  id: number;
  kind: Kind;
  mass: number;
  radius: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Merge {
  into: number;
  gone: number;
  x: number;
  y: number;
  /** Mass of the smaller of the two. */
  mass: number;
}

export function makeBody(id: number, kind: Kind, x: number, y: number, vx = 0, vy = 0, mass = KINDS[kind].mass): Body {
  return { id, kind, mass, radius: KINDS[kind].radius * Math.cbrt(mass / KINDS[kind].mass), x, y, vx, vy };
}

/** Speed for a circular orbit at distance r around mass m. */
export const circularSpeed = (m: number, r: number): number => Math.sqrt((G * m) / r);

function accelerations(bodies: readonly Body[], ax: number[], ay: number[]): void {
  for (let i = 0; i < bodies.length; i++) {
    ax[i] = 0;
    ay[i] = 0;
  }
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]!;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const r2 = Math.max(1, dx * dx + dy * dy);
      const f = G / (r2 * Math.sqrt(r2));
      ax[i]! += f * b.mass * dx;
      ay[i]! += f * b.mass * dy;
      ax[j]! -= f * a.mass * dx;
      ay[j]! -= f * a.mass * dy;
    }
  }
}

/** A step short against the quickest thing happening: the tightest pair's orbital and crossing times. */
export function suggestedStep(bodies: readonly Body[], eta = 0.01): number {
  let h = 1 / 60;
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]!;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j]!;
      const r = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      const orbital = Math.sqrt((r * r * r) / (G * (a.mass + b.mass)));
      const crossing = r / (Math.hypot(b.vx - a.vx, b.vy - a.vy) + 1e-9);
      h = Math.min(h, eta * Math.min(orbital, crossing));
    }
  }
  return Math.max(2e-4, h);
}

/** Merge every touching pair, keeping momentum; the heavier body survives. Mutates the list. */
export function mergeTouching(bodies: Body[]): Merge[] {
  const merges: Merge[] = [];
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i]!;
      const b = bodies[j]!;
      if (Math.hypot(b.x - a.x, b.y - a.y) >= (a.radius + b.radius) * 0.8) continue;
      const [big, small] = a.mass >= b.mass ? [a, b] : [b, a];
      const mass = big.mass + small.mass;
      merges.push({ into: big.id, gone: small.id, x: small.x, y: small.y, mass: small.mass });
      bodies[i] = {
        id: big.id,
        kind: big.kind,
        mass,
        radius: Math.cbrt(big.radius ** 3 + small.radius ** 3),
        x: (big.x * big.mass + small.x * small.mass) / mass,
        y: (big.y * big.mass + small.y * small.mass) / mass,
        vx: (big.vx * big.mass + small.vx * small.mass) / mass,
        vy: (big.vy * big.mass + small.vy * small.mass) / mass,
      };
      bodies.splice(j, 1);
      j = i; // the merged body may now touch others
    }
  }
  return merges;
}

/**
 * Advance the bodies by `dt` seconds. If that would take more than `maxSteps`, the rest of the time is dropped (the
 * sandbox slows down rather than lose accuracy). Returns what merged and the time actually advanced.
 */
export function advance(bodies: Body[], dt: number, maxSteps = 900): { merges: Merge[]; advanced: number } {
  const merges: Merge[] = mergeTouching(bodies);
  const ax: number[] = [];
  const ay: number[] = [];
  const bx: number[] = [];
  const by: number[] = [];
  accelerations(bodies, ax, ay);
  let left = dt;
  for (let step = 0; step < maxSteps && left > 1e-9; step++) {
    const h = Math.min(left, suggestedStep(bodies));
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]!;
      b.x += b.vx * h + 0.5 * ax[i]! * h * h;
      b.y += b.vy * h + 0.5 * ay[i]! * h * h;
    }
    accelerations(bodies, bx, by);
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]!;
      b.vx += 0.5 * (ax[i]! + bx[i]!) * h;
      b.vy += 0.5 * (ay[i]! + by[i]!) * h;
      ax[i] = bx[i]!;
      ay[i] = by[i]!;
    }
    left -= h;
    const now = mergeTouching(bodies);
    if (now.length) {
      merges.push(...now);
      accelerations(bodies, ax, ay);
    }
  }
  return { merges, advanced: dt - Math.max(0, left) };
}

/** Kinetic plus potential energy of the whole system. */
export function energy(bodies: readonly Body[]): number {
  let e = 0;
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]!;
    e += 0.5 * a.mass * (a.vx * a.vx + a.vy * a.vy);
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j]!;
      e -= (G * a.mass * b.mass) / Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
    }
  }
  return e;
}

export interface Frame {
  x: number;
  y: number;
  vx: number;
  vy: number;
  mass: number;
}

/** Centre of mass, its velocity and the total mass of the bodies that pass the filter (null when there are none). */
export function centreOfMass(bodies: readonly Body[], filter: (b: Body) => boolean = () => true): Frame | null {
  const f: Frame = { x: 0, y: 0, vx: 0, vy: 0, mass: 0 };
  for (const b of bodies) {
    if (!filter(b)) continue;
    f.mass += b.mass;
    f.x += b.x * b.mass;
    f.y += b.y * b.mass;
    f.vx += b.vx * b.mass;
    f.vy += b.vy * b.mass;
  }
  if (f.mass === 0) return null;
  f.x /= f.mass;
  f.y /= f.mass;
  f.vx /= f.mass;
  f.vy /= f.mass;
  return f;
}

/** The body pulling hardest on a point. */
export function dominantAt(bodies: readonly Body[], x: number, y: number): Body | null {
  let best: Body | null = null;
  let pull = 0;
  for (const b of bodies) {
    const p = b.mass / Math.max(1, (b.x - x) ** 2 + (b.y - y) ** 2);
    if (p > pull) {
      pull = p;
      best = b;
    }
  }
  return best;
}

/** Where a body launched now would go: a copy of the system is run ahead. */
export function predict(bodies: readonly Body[], launch: Body, seconds = 7, every = 0.05): Array<[number, number]> {
  const copy = [...bodies.map((b) => ({ ...b })), { ...launch }];
  const path: Array<[number, number]> = [[launch.x, launch.y]];
  for (let i = Math.round(seconds / every); i > 0; i--) {
    const { merges } = advance(copy, every, 40);
    const me = copy.find((b) => b.id === launch.id);
    if (!me || merges.some((m) => m.gone === launch.id || m.into === launch.id)) break;
    path.push([me.x, me.y]);
  }
  return path;
}
