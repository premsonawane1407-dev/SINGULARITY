/**
 * The Gravity Lab's picture and hands: it steps the sandbox (nbody.ts), draws it on a 2-D canvas, and turns a drag into
 * a launch. What happened (laps, collisions, escapes, challenges) is reported to the screen around it.
 */
import { advance, centreOfMass, circularSpeed, dominantAt, energy, G, KINDS, makeBody, predict, type Body, type Kind } from './nbody';
import { PRESETS, preset, type Preset, type PresetId } from './presets';
import { Watch, type Happening } from './watch';

export interface GravityStats {
  bodies: number;
  energy: number;
  /** Relative change of the total energy since the last thing added or removed. */
  drift: number;
  time: number;
}

export interface GravityEvents {
  onStats: (stats: GravityStats) => void;
  onHappening: (happening: Happening, pan: number) => void;
  onImpact: (level: number, pan: number) => void;
  onLaunch: (kind: Kind, pan: number) => void;
  /** Aiming: how fast, against what a circle and an escape would need (null: not aiming). Strength 0 … 1 drives the sound. */
  onAim: (strength: number | null) => void;
}

interface Aim {
  pointer: number;
  from: { x: number; y: number };
  to: { x: number; y: number };
  moved: boolean;
  path: Array<[number, number]>;
  label: string;
}

/** Speed given per world unit dragged. */
const DRAG_GAIN = 0.8;
const MAX_SPEED = 700;
const MAX_BODIES = 30;
const TRAIL: Record<Kind, number> = { probe: 420, planet: 520, giant: 600, star: 360 };
const TRAIL_COLOUR: Record<Kind, string> = { probe: '243, 236, 225', planet: '245, 190, 110', giant: '255, 122, 70', star: '255, 214, 150' };

export class GravityScene {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sky: HTMLCanvasElement = document.createElement('canvas');
  private readonly resize: ResizeObserver;
  private bodies: Body[] = [];
  private trails = new Map<number, Array<[number, number]>>();
  private watch = new Watch('sol');
  private presetId: PresetId = 'sol';
  private nextId = 100;
  private time = 0;
  private energy0 = 0;
  private raf = 0;
  private last = performance.now();
  private statsAt = 0;
  private width = 1;
  private height = 1;
  private ratio = 1;
  private readonly view = { x: 0, y: 0, zoom: 1 };
  private aim: Aim | null = null;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private pinch = 0;

  paused = false;
  speed = 1;
  showTrails = true;
  kind: Kind = 'planet';

  constructor(private readonly container: HTMLElement, private readonly events: GravityEvents) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'zone-canvas gravity-canvas';
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('role', 'application');
    this.canvas.setAttribute('aria-label', 'Gravity sandbox. Drag to launch a body; the drag sets its velocity. Scroll or pinch to zoom. The Launch button below does the same from the keyboard.');
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('no 2-D canvas');
    this.ctx = ctx;
    container.appendChild(this.canvas);
    this.bind();
    this.resize = new ResizeObserver(() => this.applySize());
    this.resize.observe(container);
    this.applySize();
    this.load('sol');
    this.raf = requestAnimationFrame(this.frame);
  }

  get preset(): Preset {
    return PRESETS.find((p) => p.id === this.presetId)!;
  }

  /** A read-only look at the bodies (tests). */
  snapshot(): ReadonlyArray<Readonly<Body>> {
    return this.bodies;
  }

  load(id: PresetId): void {
    this.presetId = id;
    this.bodies = preset(id);
    this.trails.clear();
    this.watch = new Watch(id);
    this.time = 0;
    this.nextId = 100;
    this.energy0 = energy(this.bodies);
    this.view.zoom = 1;
    const c = centreOfMass(this.bodies);
    this.view.x = c?.x ?? 0;
    this.view.y = c?.y ?? 0;
    this.cancelAim();
  }

  clear(): void {
    this.bodies = [];
    this.trails.clear();
    this.watch.disturb();
    this.energy0 = 0;
    this.cancelAim();
  }

  zoomBy(factor: number): void {
    this.view.zoom = Math.min(4, Math.max(0.25, this.view.zoom * factor));
  }

  /** Launch without a pointer: to the right of the star, at a multiple of the circular speed. */
  launchFromControls(factor: number): void {
    const stars = centreOfMass(this.bodies, (b) => b.kind === 'star') ?? centreOfMass(this.bodies) ?? { x: this.view.x, y: this.view.y, vx: 0, vy: 0, mass: 0 };
    const r = this.preset.extent * 0.52;
    const v = stars.mass ? circularSpeed(stars.mass + KINDS[this.kind].mass, r) * factor : 0;
    this.add(makeBody(this.nextId++, this.kind, stars.x + r, stars.y, stars.vx, stars.vy - v));
  }

  private add(body: Body): void {
    if (this.bodies.length >= MAX_BODIES) {
      const oldest = this.bodies.findIndex((b) => b.kind === 'probe');
      this.bodies.splice(oldest >= 0 ? oldest : 0, 1);
    }
    this.bodies.push(body);
    this.watch.launch(body.id);
    this.energy0 = energy(this.bodies);
    this.events.onLaunch(body.kind, this.pan(body.x));
  }

  // ── view ─────────────────────────────────────────────────────────────────────────────────
  private get scale(): number {
    return (Math.min(this.width, this.height * 0.82) / (2 * this.preset.extent)) * this.view.zoom;
  }

  private toScreen(x: number, y: number): [number, number] {
    return [this.width / 2 + (x - this.view.x) * this.scale, this.height * 0.47 + (y - this.view.y) * this.scale];
  }

  private toWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: this.view.x + (sx - this.width / 2) / this.scale, y: this.view.y + (sy - this.height * 0.47) / this.scale };
  }

  private pan(x: number): number {
    return Math.max(-1, Math.min(1, (this.toScreen(x, 0)[0] / this.width) * 2 - 1));
  }

  private applySize(): void {
    this.width = Math.max(1, this.container.clientWidth);
    this.height = Math.max(1, this.container.clientHeight);
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.ratio);
    this.canvas.height = Math.round(this.height * this.ratio);
    this.drawSky();
  }

  private drawSky(): void {
    this.sky.width = this.canvas.width;
    this.sky.height = this.canvas.height;
    const g = this.sky.getContext('2d');
    if (!g) return;
    g.fillStyle = '#070504';
    g.fillRect(0, 0, this.sky.width, this.sky.height);
    let seed = 3;
    const next = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
    for (let i = 0; i < 520; i++) {
      const a = 0.1 + 0.6 * next() ** 3;
      g.fillStyle = next() > 0.7 ? `rgba(255, 206, 150, ${a})` : `rgba(240, 232, 220, ${a})`;
      const size = (next() > 0.94 ? 2 : 1) * this.ratio;
      g.fillRect(next() * this.sky.width, next() * this.sky.height, size, size);
    }
  }

  // ── input ────────────────────────────────────────────────────────────────────────────────
  private local(e: PointerEvent | WheelEvent): { x: number; y: number } {
    const box = this.canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }

  private bind(): void {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        // a pointer that is already gone cannot be captured
      }
      this.pointers.set(e.pointerId, this.local(e));
      if (this.pointers.size === 1) {
        const at = this.local(e);
        const from = this.toWorld(at.x, at.y);
        this.aim = { pointer: e.pointerId, from, to: from, moved: false, path: [], label: '' };
        this.events.onAim(0);
      } else {
        this.cancelAim();
        this.pinch = 0;
      }
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.set(e.pointerId, this.local(e));
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const span = Math.hypot(a!.x - b!.x, a!.y - b!.y);
        if (this.pinch > 0 && span > 0) this.zoomBy(span / this.pinch);
        this.pinch = span;
        return;
      }
      const aim = this.aim;
      if (!aim || aim.pointer !== e.pointerId) return;
      const at = this.local(e);
      aim.to = this.toWorld(at.x, at.y);
      const [fx, fy] = this.toScreen(aim.from.x, aim.from.y);
      aim.moved = aim.moved || Math.hypot(at.x - fx, at.y - fy) > 8;
      if (aim.moved) this.refreshAim();
    });
    const lift = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId);
      this.pinch = 0;
      const aim = this.aim;
      if (!aim || aim.pointer !== e.pointerId) return;
      if (e.type === 'pointerup' && aim.moved) this.add(this.aimedBody(this.nextId++));
      this.cancelAim();
    };
    c.addEventListener('pointerup', lift);
    c.addEventListener('pointercancel', lift);
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoomBy(Math.exp(-e.deltaY * 0.0012));
      },
      { passive: false },
    );
    window.addEventListener('keydown', this.onEscape, true);
  }

  /** Escape drops a launch being aimed. It listens first, so the same press does not also open the pause menu. */
  private onEscape = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || !this.aim) return;
    e.preventDefault();
    this.cancelAim();
  };

  private cancelAim(): void {
    if (!this.aim) return;
    this.aim = null;
    this.events.onAim(null);
  }

  private aimedBody(id: number): Body {
    const { from, to } = this.aim!;
    let vx = (to.x - from.x) * DRAG_GAIN;
    let vy = (to.y - from.y) * DRAG_GAIN;
    const speed = Math.hypot(vx, vy);
    if (speed > MAX_SPEED) {
      vx *= MAX_SPEED / speed;
      vy *= MAX_SPEED / speed;
    }
    return makeBody(id, this.kind, from.x, from.y, vx, vy);
  }

  private refreshAim(): void {
    const aim = this.aim!;
    const body = this.aimedBody(-1);
    aim.path = predict(this.bodies, body);
    const primary = dominantAt(this.bodies, body.x, body.y);
    let strength = Math.min(1, Math.hypot(body.vx, body.vy) / 350);
    if (primary) {
      const r = Math.max(1, Math.hypot(body.x - primary.x, body.y - primary.y));
      const circular = Math.sqrt((G * (primary.mass + body.mass)) / r);
      const speed = Math.hypot(body.vx - primary.vx, body.vy - primary.vy);
      aim.label = `${(speed / circular).toFixed(2)} × circular · ${(speed / (circular * Math.SQRT2)).toFixed(2)} × escape`;
      strength = Math.min(1, speed / (circular * 2));
    } else aim.label = `${Math.hypot(body.vx, body.vy).toFixed(0)} units/s`;
    this.events.onAim(strength);
  }

  // ── the frame ────────────────────────────────────────────────────────────────────────────
  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const real = Math.min(1 / 30, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (!this.paused && this.bodies.length) this.step(real * this.speed);

    // keep the heavy bodies in view
    const heavy = centreOfMass(this.bodies, (b) => b.kind !== 'probe') ?? centreOfMass(this.bodies);
    if (heavy && !this.aim) {
      const k = 1 - Math.exp(-real * 1.6);
      this.view.x += (heavy.x - this.view.x) * k;
      this.view.y += (heavy.y - this.view.y) * k;
    }
    this.draw();

    if (now - this.statsAt > 250) {
      this.statsAt = now;
      const e = energy(this.bodies);
      this.events.onStats({ bodies: this.bodies.length, energy: e, drift: this.energy0 ? (e - this.energy0) / Math.abs(this.energy0) : 0, time: this.time });
    }
  };

  private step(dt: number): void {
    const { merges, advanced } = advance(this.bodies, dt);
    this.time += advanced;
    for (const merge of merges) {
      this.trails.delete(merge.gone);
      this.events.onImpact(merge.mass >= 1e6 ? 1 : merge.mass >= 1e4 ? 0.7 : merge.mass >= 1e3 ? 0.45 : 0.2, this.pan(merge.x));
      this.energy0 = energy(this.bodies);
    }
    for (const happening of this.watch.update(this.bodies, this.time)) {
      const body = 'id' in happening && happening.type !== 'objective' ? this.bodies.find((b) => b.id === happening.id) : undefined;
      this.events.onHappening(happening, body ? this.pan(body.x) : 0);
    }
    // what has gone far beyond sight is let go
    const before = this.bodies.length;
    this.bodies = this.bodies.filter((b) => Math.hypot(b.x - this.view.x, b.y - this.view.y) < 6000);
    if (this.bodies.length !== before) this.energy0 = energy(this.bodies);
    for (const b of this.bodies) {
      let trail = this.trails.get(b.id);
      if (!trail) this.trails.set(b.id, (trail = []));
      trail.push([b.x, b.y]);
      if (trail.length > TRAIL[b.kind]) trail.shift();
    }
  }

  // ── drawing ──────────────────────────────────────────────────────────────────────────────
  private draw(): void {
    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.drawImage(this.sky, 0, 0);
    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);

    // faint distance rings about the centre of mass
    const centre = centreOfMass(this.bodies) ?? { x: this.view.x, y: this.view.y };
    const [cx, cy] = this.toScreen(centre.x, centre.y);
    g.strokeStyle = 'rgba(241, 224, 200, 0.06)';
    g.lineWidth = 1;
    for (let r = 100; r <= 700; r += 100) {
      g.beginPath();
      g.arc(cx, cy, r * this.scale, 0, Math.PI * 2);
      g.stroke();
    }

    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (this.showTrails) {
      for (const b of this.bodies) {
        const trail = this.trails.get(b.id);
        if (!trail || trail.length < 2) continue;
        const parts = 10;
        g.lineWidth = b.kind === 'star' ? 2 : b.kind === 'probe' ? 1.1 : 1.6;
        for (let p = 0; p < parts; p++) {
          const from = Math.floor((p * (trail.length - 1)) / parts);
          const to = Math.floor(((p + 1) * (trail.length - 1)) / parts);
          if (to <= from) continue;
          g.strokeStyle = `rgba(${TRAIL_COLOUR[b.kind]}, ${(0.55 * (p + 1) ** 2) / parts ** 2})`;
          g.beginPath();
          g.moveTo(...this.toScreen(...trail[from]!));
          for (let i = from + 1; i <= to; i++) g.lineTo(...this.toScreen(...trail[i]!));
          g.stroke();
        }
      }
    }

    const star = this.bodies.find((b) => b.kind === 'star');
    for (const b of this.bodies) this.drawBody(b, star);
    g.globalCompositeOperation = 'source-over';
    if (this.aim?.moved) this.drawAim();
    else if (this.aim) {
      const [x, y] = this.toScreen(this.aim.from.x, this.aim.from.y);
      g.strokeStyle = 'rgba(245, 180, 85, 0.9)';
      g.beginPath();
      g.arc(x, y, Math.max(6, KINDS[this.kind].radius * this.scale), 0, Math.PI * 2);
      g.stroke();
    }
  }

  private drawBody(b: Body, star: Body | undefined): void {
    const g = this.ctx;
    const [x, y] = this.toScreen(b.x, b.y);
    const r = Math.max(b.kind === 'probe' ? 2.4 : 3.5, b.radius * this.scale);
    if (x < -r * 4 || y < -r * 4 || x > this.width + r * 4 || y > this.height + r * 4) return;
    g.globalCompositeOperation = 'lighter';
    const halo = b.kind === 'star' ? r * 4.2 : r * 2.6;
    const glow = g.createRadialGradient(x, y, r * 0.6, x, y, halo);
    glow.addColorStop(0, `rgba(${TRAIL_COLOUR[b.kind]}, ${b.kind === 'star' ? 0.5 : 0.22})`);
    glow.addColorStop(1, `rgba(${TRAIL_COLOUR[b.kind]}, 0)`);
    g.fillStyle = glow;
    g.beginPath();
    g.arc(x, y, halo, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'source-over';

    if (b.kind === 'probe') {
      g.fillStyle = '#f6efe4';
      g.beginPath();
      g.moveTo(x, y - r * 1.3);
      g.lineTo(x + r, y);
      g.lineTo(x, y + r * 1.3);
      g.lineTo(x - r, y);
      g.fill();
      return;
    }
    // worlds are lit from the nearest star
    let lx = -0.6;
    let ly = -0.6;
    if (star && b.kind !== 'star') {
      const d = Math.hypot(star.x - b.x, star.y - b.y) || 1;
      lx = (star.x - b.x) / d;
      ly = (star.y - b.y) / d;
    }
    const face = b.kind === 'star' ? g.createRadialGradient(x, y, 0, x, y, r) : g.createRadialGradient(x + lx * r * 0.55, y + ly * r * 0.55, r * 0.1, x, y, r * 1.25);
    const stops = b.kind === 'star' ? ['#fffaf0', '#ffd27a', '#ff8f2e'] : b.kind === 'giant' ? ['#ffd2a6', '#c0653a', '#3a1b10'] : ['#fdeac8', '#c89458', '#35230f'];
    face.addColorStop(0, stops[0]!);
    face.addColorStop(0.55, stops[1]!);
    face.addColorStop(1, stops[2]!);
    g.fillStyle = face;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  private drawAim(): void {
    const g = this.ctx;
    const aim = this.aim!;
    const [fx, fy] = this.toScreen(aim.from.x, aim.from.y);
    const [tx, ty] = this.toScreen(aim.to.x, aim.to.y);
    g.setLineDash([3, 7]);
    g.strokeStyle = 'rgba(243, 236, 225, 0.75)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(fx, fy);
    for (const [x, y] of aim.path) g.lineTo(...this.toScreen(x, y));
    g.stroke();
    g.setLineDash([]);

    const a = Math.atan2(ty - fy, tx - fx);
    g.strokeStyle = g.fillStyle = '#f5b455';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(fx, fy);
    g.lineTo(tx, ty);
    g.stroke();
    g.beginPath();
    g.moveTo(tx, ty);
    g.lineTo(tx - 11 * Math.cos(a - 0.42), ty - 11 * Math.sin(a - 0.42));
    g.lineTo(tx - 11 * Math.cos(a + 0.42), ty - 11 * Math.sin(a + 0.42));
    g.fill();
    g.beginPath();
    g.arc(fx, fy, Math.max(4, KINDS[this.kind].radius * this.scale), 0, Math.PI * 2);
    g.stroke();

    g.font = '500 14px "Singularity Display", system-ui, sans-serif';
    g.textAlign = 'center';
    const lx = Math.min(this.width - 130, Math.max(130, tx));
    const ly = Math.min(this.height - 14, Math.max(22, ty + (ty > fy ? 26 : -16)));
    g.fillStyle = 'rgba(9, 6, 5, 0.75)';
    const w = g.measureText(aim.label).width;
    g.fillRect(lx - w / 2 - 8, ly - 15, w + 16, 21);
    g.fillStyle = '#f4ede3';
    g.fillText(aim.label, lx, ly);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.resize.disconnect();
    window.removeEventListener('keydown', this.onEscape, true);
    this.cancelAim();
    this.canvas.remove();
  }
}
