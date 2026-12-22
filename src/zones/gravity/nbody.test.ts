import { describe, expect, it } from 'vitest';
import { G, advance, centreOfMass, circularSpeed, energy, makeBody, mergeTouching, predict, type Body } from './nbody';
import { EIGHT_L, EIGHT_PERIOD, TROJAN_PERIOD, preset, type PresetId } from './presets';
import { Watch, type Happening } from './watch';

const run = (bodies: Body[], seconds: number, watch?: Watch, start = 0): Happening[] => {
  const seen: Happening[] = [];
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
    advance(bodies, Math.min(1 / 60, seconds - t));
    if (watch) seen.push(...watch.update(bodies, start + t + 1 / 60));
  }
  return seen;
};
const objectives = (seen: Happening[]) => seen.flatMap((h) => (h.type === 'objective' ? [h.id] : []));

describe('gravity', () => {
  it('returns a light planet to its start after one Kepler period', () => {
    const r = 200;
    const M = 2e6;
    const bodies = [makeBody(1, 'star', 0, 0), makeBody(2, 'probe', r, 0, 0, -circularSpeed(M, r))];
    run(bodies, 2 * Math.PI * Math.sqrt(r ** 3 / (G * M)));
    expect(Math.hypot(bodies[1]!.x - r, bodies[1]!.y)).toBeLessThan(0.5);
  });

  it.each<[PresetId, number]>([
    ['sol', 60],
    ['binary', 60],
    ['eight', 45],
    ['trojans', 60],
  ])('keeps the energy of %s steady', (id, seconds) => {
    const bodies = preset(id);
    const before = energy(bodies);
    const count = bodies.length;
    run(bodies, seconds);
    expect(bodies.length).toBe(count);
    expect(Math.abs((energy(bodies) - before) / before)).toBeLessThan(2e-3);
  });

  it('closes the figure eight', () => {
    const bodies = preset('eight');
    const start = bodies.map((b) => ({ x: b.x, y: b.y }));
    run(bodies, EIGHT_PERIOD);
    bodies.forEach((b, i) => expect(Math.hypot(b.x - start[i]!.x, b.y - start[i]!.y)).toBeLessThan(EIGHT_L * 0.02));
  });

  it('keeps mass and momentum through a collision', () => {
    const bodies = [makeBody(1, 'giant', 0, 0, 10, 0), makeBody(2, 'planet', 15, 0, -40, 5)];
    const p = bodies.reduce((s, b) => ({ x: s.x + b.mass * b.vx, y: s.y + b.mass * b.vy }), { x: 0, y: 0 });
    const merges = mergeTouching(bodies);
    expect(merges).toHaveLength(1);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]!.id).toBe(1);
    expect(bodies[0]!.mass).toBe(4.2e4);
    expect(bodies[0]!.mass * bodies[0]!.vx).toBeCloseTo(p.x, 6);
    expect(bodies[0]!.mass * bodies[0]!.vy).toBeCloseTo(p.y, 6);
  });

  it('balances every preset except the figure eight’s own frame', () => {
    for (const id of ['sol', 'binary', 'slingshot', 'trojans', 'eight'] as const) {
      const c = centreOfMass(preset(id))!;
      expect(Math.hypot(c.x, c.y), id).toBeLessThan(1e-6);
      expect(Math.hypot(c.vx, c.vy), id).toBeLessThan(1e-3);
    }
  });

  it('predicts the path a launched body really takes', () => {
    const bodies = preset('sol');
    const probe = makeBody(50, 'probe', 0, 260, circularSpeed(2e6, 260), 0);
    const path = predict(bodies, probe, 3);
    const real = [...bodies, { ...probe }];
    run(real, 3);
    const end = path[path.length - 1]!;
    const me = real.find((b) => b.id === 50)!;
    expect(Math.hypot(me.x - end[0], me.y - end[1])).toBeLessThan(3);
  });
});

describe('what the sandbox celebrates', () => {
  it('counts two laps of a launched world, and the famous orbits only when left alone', () => {
    const bodies = preset('sol');
    const watch = new Watch('sol');
    bodies.push(makeBody(9, 'probe', 0, 120, circularSpeed(2e6, 120), 0));
    watch.launch(9);
    // (the star wobbles under the giant, so the orbit is a little longer than a circle’s: allow for it)
    expect(objectives(run(bodies, 2.5 * ((2 * Math.PI * 120) / circularSpeed(2e6, 120)), watch))).toContain('gl-orbit');
  });

  it('notices an escape', () => {
    const bodies = preset('sol');
    const watch = new Watch('sol');
    bodies.push(makeBody(9, 'probe', 0, 250, circularSpeed(2e6, 250) * 1.8, 0));
    watch.launch(9);
    const seen = run(bodies, 15, watch);
    expect(seen.some((h) => h.type === 'escaped' && h.id === 9)).toBe(true);
    expect(objectives(seen)).toContain('gl-escape');
  });

  it('awards the figure eight and the Trojans after a full period', () => {
    expect(objectives(run(preset('eight'), EIGHT_PERIOD + 0.2, new Watch('eight')))).toEqual(['gl-eight']);
    expect(objectives(run(preset('trojans'), TROJAN_PERIOD + 0.2, new Watch('trojans')))).toEqual(['gl-lagrange']);
    const disturbed = new Watch('eight');
    disturbed.disturb();
    expect(objectives(run(preset('eight'), EIGHT_PERIOD + 0.2, disturbed))).toEqual([]);
  });

  it('can be won: some launch in “Slingshot” gains energy from the giant', () => {
    let won: [number, number] | null = null;
    // search launches from one spot, over speed (× circular) and direction
    for (let speed = 0.8; speed <= 1.3 && !won; speed += 0.05) {
      for (let angle = -40; angle <= 40 && !won; angle += 4) {
        const bodies = preset('slingshot');
        const r = 220;
        const v = circularSpeed(2e6, r) * speed;
        const a = (angle * Math.PI) / 180;
        bodies.push(makeBody(9, 'probe', 0, r, v * Math.cos(a), -v * Math.sin(a)));
        const watch = new Watch('slingshot');
        watch.launch(9);
        if (objectives(run(bodies, 12, watch)).includes('gl-slingshot')) won = [speed, angle];
      }
    }
    expect(won).not.toBeNull();
  }, 60_000);
});
