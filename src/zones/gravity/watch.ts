/** Watches the sandbox for the things worth celebrating: laps, escapes, a slingshot, and the two famous orbits. */
import type { ObjectiveId } from '../../progress/catalogue';
import { G, centreOfMass, type Body } from './nbody';
import { EIGHT_PERIOD, TROJAN_PERIOD, type PresetId } from './presets';

export type Happening =
  | { type: 'lap'; id: number; distance: number }
  | { type: 'escaped'; id: number }
  | { type: 'objective'; id: ObjectiveId };

interface Track {
  angle: number | null;
  turned: number;
  laps: number;
  escaped: boolean;
  /** Slingshot: whether it has been away from the giant, and its energy when it came near. */
  away: boolean;
  energyIn: number | null;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const NEAR = 95;
const FAR = 150;

export class Watch {
  private readonly tracks = new Map<number, Track>();
  private readonly launched = new Set<number>();
  private readonly done = new Set<ObjectiveId>();
  /** True once the player has added or removed something: the famous orbits then no longer count. */
  private disturbed = false;

  constructor(private readonly preset: PresetId) {}

  launch(id: number): void {
    this.launched.add(id);
    this.disturbed = true;
  }

  disturb(): void {
    this.disturbed = true;
  }

  private track(id: number): Track {
    let t = this.tracks.get(id);
    if (!t) {
      t = { angle: null, turned: 0, laps: 0, escaped: false, away: false, energyIn: null };
      this.tracks.set(id, t);
    }
    return t;
  }

  update(bodies: readonly Body[], time: number): Happening[] {
    const out: Happening[] = [];
    const award = (id: ObjectiveId) => {
      if (!this.done.has(id)) {
        this.done.add(id);
        out.push({ type: 'objective', id });
      }
    };
    const all = centreOfMass(bodies);
    if (!all) return out;
    const stars = centreOfMass(bodies, (b) => b.kind === 'star');
    const star = bodies.find((b) => b.kind === 'star');
    const giant = bodies.find((b) => b.kind === 'giant');

    for (const b of bodies) {
      if (b.kind === 'star') continue;
      const t = this.track(b.id);
      const mine = this.launched.has(b.id);
      const d = Math.hypot(b.x - all.x, b.y - all.y);

      // escape: far, leaving, and with more than escape energy
      if (!t.escaped && d > 850) {
        const vx = b.vx - all.vx;
        const vy = b.vy - all.vy;
        const outward = (b.x - all.x) * vx + (b.y - all.y) * vy > 0;
        if (outward && (vx * vx + vy * vy) / 2 - (G * all.mass) / d > 0) {
          t.escaped = true;
          out.push({ type: 'escaped', id: b.id });
          if (mine) award('gl-escape');
        }
      }

      if (stars && !t.escaped) {
        const angle = Math.atan2(b.y - stars.y, b.x - stars.x);
        if (t.angle !== null) t.turned += wrap(angle - t.angle);
        t.angle = angle;
        const laps = Math.floor(Math.abs(t.turned) / (Math.PI * 2));
        if (laps > t.laps) {
          t.laps = laps;
          out.push({ type: 'lap', id: b.id, distance: Math.hypot(b.x - stars.x, b.y - stars.y) });
          if (mine && laps >= 2 && d < 850) award('gl-orbit');
        }
      }

      if (this.preset === 'slingshot' && mine && star && giant && giant.id !== b.id) {
        const near = Math.hypot(b.x - giant.x, b.y - giant.y);
        const e = ((b.vx - star.vx) ** 2 + (b.vy - star.vy) ** 2) / 2 - (G * star.mass) / Math.max(1, Math.hypot(b.x - star.x, b.y - star.y));
        if (near > FAR) {
          if (t.energyIn !== null && e - t.energyIn >= 0.2 * Math.abs(t.energyIn)) award('gl-slingshot');
          t.energyIn = null;
          t.away = true;
        } else if (near < NEAR && t.away && t.energyIn === null) t.energyIn = e;
      }
    }

    if (this.preset === 'eight' && !this.disturbed && time >= EIGHT_PERIOD && bodies.length === 3) award('gl-eight');
    if (this.preset === 'trojans' && !this.disturbed && time >= TROJAN_PERIOD && star && giant) {
      const giantAngle = Math.atan2(giant.y - star.y, giant.x - star.x);
      const probes = bodies.filter((b) => b.kind === 'probe');
      const keeping = probes.every((p) => {
        const lead = Math.abs(wrap(Math.atan2(p.y - star.y, p.x - star.x) - giantAngle));
        return lead > Math.PI / 6 && lead < Math.PI * 0.6;
      });
      if (probes.length === 6 && keeping) award('gl-lagrange');
    }
    return out;
  }
}
