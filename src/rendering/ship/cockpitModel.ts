import {
  BoxGeometry,
  CanvasTexture,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Quaternion,
  SRGBColorSpace,
  Shape,
  Vector3,
  type Material,
} from 'three';

/**
 * The inside of the ship, seen from the pilot's eye (the origin; the nose points along −Z): a dark canopy frame with a roof
 * and overhead panels, a dashboard with three screens that show the *real* instruments, side consoles and two seats. Built
 * from code, in metres. The window itself is not modelled: it is the ray-traced picture behind.
 */

/** What the dashboard screens show. Strings are formatted by the caller. */
export interface DashData {
  distance: string;
  altitude: string;
  speed: string;
  gamma: string;
  dilation: string;
  aboard: string;
  outside: string;
  tide: string;
  fuel: number;
  engine: boolean;
  auto: boolean;
  tideWarn: boolean;
  fuelLow: boolean;
  /** 0 … 1 position of the ship between the horizon and 100 M, for the position bar. */
  depth: number;
}

export interface CockpitParts {
  group: Group;
  setDash(data: DashData | null): void;
  /** Console light level (thrust): 0 … 1. */
  animate(thrust: number, time: number, shake: boolean): void;
  dispose(): void;
}

const SCREEN_W = 320;
const SCREEN_H = 200;
const INK = '#f4ede3';
const DIM = '#9a8b7a';
const BG = '#0b0806';
const AMBER = '#f5b455';
const LINE = 'rgba(250,232,210,0.18)';

function beam(a: Vector3, b: Vector3, thick: number, material: Material): Mesh {
  const length = a.distanceTo(b);
  const m = new Mesh(new BoxGeometry(thick, length, thick), material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  return m;
}

function makeScreen(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; texture: CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = SCREEN_W;
  canvas.height = SCREEN_H;
  const ctx = canvas.getContext('2d')!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return { canvas, ctx, texture };
}

function frame(ctx: CanvasRenderingContext2D, title: string) {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.strokeRect(6, 6, SCREEN_W - 12, SCREEN_H - 12);
  ctx.fillStyle = DIM;
  ctx.font = '500 15px "Singularity Display", "Segoe UI", sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(title, 20, 16);
}

function row(ctx: CanvasRenderingContext2D, y: number, label: string, value: string, sub = '', warn = false) {
  ctx.fillStyle = DIM;
  ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(label.toUpperCase(), 20, y);
  ctx.fillStyle = warn ? AMBER : INK;
  ctx.font = '600 26px Consolas, "Courier New", monospace';
  ctx.fillText(value, 20, y + 15);
  if (sub) {
    ctx.fillStyle = DIM;
    ctx.font = '14px Consolas, "Courier New", monospace';
    ctx.fillText(sub, 20, y + 45);
  }
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fraction: number, warn: boolean) {
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = warn ? AMBER : INK;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, fraction)) * w, h);
}

export function createCockpit(): CockpitParts {
  const group = new Group();
  const solids: Array<{ dispose(): void }> = [];
  const track = <T extends { dispose(): void }>(o: T): T => {
    solids.push(o);
    return o;
  };
  const dark = track(new MeshStandardMaterial({ color: 0x1b1816, metalness: 0.55, roughness: 0.55 }));
  const darker = track(new MeshStandardMaterial({ color: 0x0f0d0c, metalness: 0.5, roughness: 0.62 }));
  const panel = track(new MeshStandardMaterial({ color: 0x302a26, metalness: 0.4, roughness: 0.55 }));
  const seatMat = track(new MeshStandardMaterial({ color: 0x4a2c1c, metalness: 0.05, roughness: 0.78 }));
  const strip = track(new MeshBasicMaterial({ color: 0xbfb4a6 }));
  const amberStrip = track(new MeshBasicMaterial({ color: 0xff9a2e }));
  const redStrip = track(new MeshBasicMaterial({ color: 0xff3b2a }));

  const add = (m: Mesh) => {
    group.add(m);
    return m;
  };
  const box = (w: number, h: number, d: number, material: Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const m = new Mesh(track(new BoxGeometry(w, h, d)), material);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    return add(m);
  };

  // dashboard: a side profile (distance ahead, height) extruded across the cabin
  const profile = new Shape();
  const pts: Array<[number, number]> = [
    [2.0, -0.4],
    [1.9, -0.45],
    [0.75, -0.8],
    [0.75, -1.9],
    [2.0, -1.9],
  ];
  pts.forEach(([d, y], i) => (i === 0 ? profile.moveTo(d, y) : profile.lineTo(d, y)));
  profile.closePath();
  const dashGeo = track(new ExtrudeGeometry(profile, { depth: 3.6, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 }));
  dashGeo.rotateY(Math.PI / 2); // distance ahead → −z, extrusion → x
  dashGeo.translate(-1.8, 0, 0);
  dashGeo.computeVertexNormals();
  add(new Mesh(dashGeo, panel));

  // the screens stand on the dashboard, tilted up towards the pilot's eyes
  const tilt = -0.5;
  const screens = [
    { x: -0.9, w: 0.6, h: 0.38, yaw: 0.42, title: 'MOTION' },
    { x: 0, w: 0.8, h: 0.5, yaw: 0, title: 'POSITION' },
    { x: 0.9, w: 0.6, h: 0.38, yaw: -0.42, title: 'SYSTEMS' },
  ].map((s) => {
    const sc = makeScreen();
    const mat = track(new MeshBasicMaterial({ map: sc.texture, toneMapped: false }));
    const bezel = new Mesh(track(new PlaneGeometry(s.w + 0.05, s.h + 0.05)), darker);
    const plane = new Mesh(track(new PlaneGeometry(s.w, s.h)), mat);
    const holder = new Group();
    holder.rotation.order = 'YXZ';
    holder.rotation.set(tilt, s.yaw, 0);
    holder.position.set(s.x, -0.4, -1.4 + Math.abs(s.x) * 0.12);
    bezel.position.z = 0.004;
    plane.position.z = 0.012;
    holder.add(bezel, plane);
    group.add(holder);
    track(sc.texture);
    return { ...sc, title: s.title };
  });

  // glare shield and its light strips, instruments' hood
  box(3.7, 0.06, 0.14, darker, 0, -0.4, -1.97);
  for (let i = -6; i <= 6; i++) {
    const m = i === 0 ? redStrip : i % 3 === 0 ? amberStrip : strip;
    box(0.07, 0.01, 0.022, m, i * 0.26, -0.424, -1.86, -0.3);
  }
  // raised rim around the screens and a row of switches below them
  box(3.2, 0.05, 0.07, darker, 0, -0.78, -0.95, -0.44);
  for (let i = -7; i <= 7; i++) box(0.03, 0.025, 0.025, i % 2 === 0 ? strip : amberStrip, i * 0.2, -0.82, -0.88, -0.44);

  // roof and overhead panels
  box(3.6, 0.22, 1.1, dark, 0, 0.84, -0.9, 0.08);
  box(3.0, 0.03, 0.55, panel, 0, 0.7, -0.55, 0.2);
  for (let i = -5; i <= 5; i++) box(0.055, 0.012, 0.045, i % 3 === 0 ? amberStrip : strip, i * 0.22, 0.683, -0.45, 0.2);
  box(0.62, 0.24, 0.42, panel, 0, 0.6, -0.62, 0.18);

  // canopy pillars (lean outwards towards the roof) and the lower side rails
  for (const side of [-1, 1]) {
    group.add(beam(new Vector3(side * 1.55, -0.42, -2.0), new Vector3(side * 1.3, 0.72, -1.15), 0.09, dark));
    group.add(beam(new Vector3(side * 1.22, -0.2, -1.5), new Vector3(side * 2.4, -0.5, -0.4), 0.09, darker));
    group.add(beam(new Vector3(side * 1.12, 0.72, -1.0), new Vector3(side * 2.3, 0.7, -0.1), 0.1, dark));
    box(0.008, 0.7, 0.008, strip, side * 1.3, 0.1, -1.4, 0, 0, -side * 0.28);
  }

  // side consoles and the two seats
  for (const side of [-1, 1]) {
    box(1.0, 0.45, 1.8, panel, side * 1.95, -0.85, -0.55, 0.08, side * 0.12, side * 0.28);
    box(0.5, 0.012, 0.02, strip, side * 1.8, -0.62, -0.3, 0, side * 0.1, side * 0.28);
    box(0.55, 1.0, 0.28, seatMat, side * 1.15, -0.78, 0.55, -0.12, 0, 0);
    box(0.42, 0.34, 0.22, seatMat, side * 1.15, -0.1, 0.62, -0.18, 0, 0);
  }

  // glow from the screens onto the dashboard and the roof
  const screenLight = new PointLight(0xffd9ae, 3.2, 5, 1.4);
  screenLight.position.set(0, -0.1, -0.9);
  group.add(screenLight);

  let key = '';
  const draw = (d: DashData) => {
    const [left, mid, right] = screens;
    if (!left || !mid || !right) return;
    // MOTION
    frame(left.ctx, 'MOTION');
    row(left.ctx, 42, 'Speed', `${d.speed} c`, `γ ${d.gamma}`);
    row(left.ctx, 112, 'Time', `×${d.dilation}`, `${d.aboard} aboard`);
    left.ctx.fillStyle = DIM;
    left.ctx.font = '14px Consolas, "Courier New", monospace';
    left.ctx.fillText(`${d.outside} out`, 20, 172);
    left.texture.needsUpdate = true;
    // POSITION
    frame(mid.ctx, 'POSITION');
    row(mid.ctx, 42, 'Distance', `${d.distance} M`, `${d.altitude} M above the horizon`);
    mid.ctx.fillStyle = DIM;
    mid.ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    mid.ctx.fillText('HORIZON', 20, 150);
    mid.ctx.fillText('100 M', SCREEN_W - 62, 150);
    bar(mid.ctx, 20, 168, SCREEN_W - 40, 8, d.depth, false);
    mid.texture.needsUpdate = true;
    // SYSTEMS
    frame(right.ctx, 'SYSTEMS');
    row(right.ctx, 42, 'Tide', `${d.tide} g`, 'across 2 m', d.tideWarn);
    right.ctx.fillStyle = DIM;
    right.ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
    right.ctx.fillText('FUEL', 20, 112);
    bar(right.ctx, 20, 134, SCREEN_W - 40, 9, d.fuel, d.fuelLow);
    const lights: Array<[string, boolean, boolean]> = [
      ['ENGINE', d.engine, false],
      ['AUTO', d.auto, false],
      ['TIDE', d.tideWarn, true],
      ['FUEL', d.fuelLow, true],
    ];
    lights.forEach(([label, on, warn], i) => {
      const x = 20 + i * 72;
      right.ctx.beginPath();
      right.ctx.arc(x + 5, 168, 5, 0, Math.PI * 2);
      right.ctx.fillStyle = on ? (warn ? AMBER : '#ffffff') : 'rgba(255,255,255,0.16)';
      right.ctx.fill();
      right.ctx.fillStyle = DIM;
      right.ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      right.ctx.fillText(label, x + 14, 162);
    });
    right.texture.needsUpdate = true;
  };

  return {
    group,
    setDash(data) {
      if (!data) return;
      const k = JSON.stringify(data);
      if (k === key) return;
      key = k;
      draw(data);
    },
    animate(thrust, time, shake) {
      screenLight.intensity = 3.2 + 1.2 * thrust;
      if (shake && thrust > 0.05) group.position.set(Math.sin(time * 61) * 0.0035 * thrust, Math.cos(time * 53) * 0.0035 * thrust, 0);
      else group.position.set(0, 0, 0);
    },
    dispose() {
      for (const s of solids) s.dispose();
    },
  };
}
