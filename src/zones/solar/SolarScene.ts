/**
 * The Sol System chart in 3-D: the planets where they really are on the chosen date (ephemeris.ts), with procedural
 * surfaces. In the readable scale distances are compressed (r^0.6) and worlds are drawn large; "true distances" shows
 * how empty it really is. The camera orbits the Sun, or the world you have flown to.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Data3DTexture,
  DoubleSide,
  Group,
  Line,
  LineBasicMaterial,
  LineLoop,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  RedFormat,
  RepeatWrapping,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
  WebGLRenderer,
} from 'three';
import { PLANET_IDS, type PlanetId } from '../../progress/save';
import { BODIES, BODY_ORDER, type BodyId } from './bodies';
import { AU_KM, J2000, JD_MAX, JD_MIN, heliocentric, orbitAt, pointOnOrbit, type Position } from './ephemeris';
import { BELT_FRAGMENT, BELT_VERTEX, BODY_VERTEX, NOISE_SIZE, PLANET_FRAGMENT, RING_FRAGMENT, RING_VERTEX, SUN_FRAGMENT } from './shaders';
import { RATES, solarStore, type ScaleMode } from './solarStore';

export interface Label {
  id: BodyId;
  x: number;
  y: number;
  /** Apparent radius in CSS pixels. */
  radius: number;
  visible: boolean;
}

export interface SolarEvents {
  onFrame: (labels: readonly Label[]) => void;
  /** A planet has gone once more round the Sun while time runs. `pan` is where it is on screen, −1 … 1. */
  onLap: (id: PlanetId, pan: number) => void;
  onSignalArrived: (to: BodyId) => void;
}

const TYPE: Record<PlanetId, number> = { mercury: 0, venus: 1, earth: 2, mars: 3, jupiter: 4, saturn: 4, uranus: 5, neptune: 5 };
const RIM: Partial<Record<PlanetId, [string, number]>> = { venus: ['#ffd9a0', 0.55], earth: ['#8fc0ff', 0.7], mars: ['#ff9d6a', 0.25], jupiter: ['#ffdcae', 0.25], saturn: ['#ffe4b0', 0.25], uranus: ['#c8f0ee', 0.45], neptune: ['#7fa6ff', 0.6] };
const SIGNAL_SECONDS = 4.5;

/** Scene units: 1 au = 10 in true distances; compressed to 10·r^0.6 in the readable chart. */
export function toScene(p: Position, scale: ScaleMode, out = new Vector3()): Vector3 {
  const r = Math.hypot(p.x, p.y, p.z);
  const k = r === 0 ? 0 : scale === 'true' ? 10 : (10 * Math.pow(r, 0.6)) / r;
  // ecliptic (x, y, z) → scene (x, z, −y): the ecliptic is the floor, north is up
  return out.set(p.x * k, p.z * k, -p.y * k);
}

export function sceneRadius(id: BodyId, scale: ScaleMode): number {
  if (scale === 'true') return (BODIES[id].radiusKm / AU_KM) * 10;
  return id === 'sun' ? 2.5 : 0.2 * Math.pow(BODIES[id].radiusKm / 2440, 0.48);
}

interface Body {
  id: BodyId;
  group: Group;
  mesh: Mesh;
  material: ShaderMaterial;
  orbit: LineLoop | null;
  /** Last ecliptic longitude, to notice laps. */
  longitude: number | null;
}

function glowTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d')!;
  const gradient = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(255, 226, 170, 0.95)');
  gradient.addColorStop(0.2, 'rgba(255, 170, 70, 0.45)');
  gradient.addColorStop(0.48, 'rgba(255, 110, 30, 0.11)');
  gradient.addColorStop(1, 'rgba(255, 90, 20, 0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 256, 256);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Random numbers the surface noise is read from; the same sky of worlds every visit. */
function noiseTexture(): Data3DTexture {
  const data = new Uint8Array(NOISE_SIZE ** 3);
  let seed = 31;
  for (let i = 0; i < data.length; i++) data[i] = (seed = (seed * 16_807) % 2_147_483_647) % 256;
  const texture = new Data3DTexture(data, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE);
  texture.format = RedFormat;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

export class SolarScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(45, 1, 0.1, 20_000);
  private readonly canvas: HTMLCanvasElement;
  private readonly bodies = new Map<BodyId, Body>();
  private readonly moon: Mesh;
  private readonly glow: Sprite;
  private readonly belt: ShaderMaterial;
  private readonly ringMaterial: ShaderMaterial;
  private readonly signalLine: Line;
  private readonly signalDot: Mesh;
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly resize: ResizeObserver;
  private readonly unsubscribe: () => void;
  private raf = 0;
  private last = performance.now();
  private time = 0;
  private scale: ScaleMode;
  private orbitsAt = Number.NaN;
  private ready = false;
  /** Settles when the shaders are ready. */
  private readonly compiled: Promise<void>;

  // camera: where it wants to be and where it is (smoothed)
  private readonly target = new Vector3();
  private radius = 0;
  private azimuth = 0.55;
  private polar = 0.9;
  private wantRadius: number;
  private wantAzimuth = 0.55;
  private wantPolar = 0.9;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private travelled = 0;
  private width = 1;
  private height = 1;

  constructor(private readonly container: HTMLElement, private readonly events: SolarEvents) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'zone-canvas solar-canvas';
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('role', 'application');
    this.canvas.setAttribute('aria-label', 'The Sol System. Drag to look around, scroll or pinch to zoom, click a world to fly to it. Arrow keys look around, plus and minus zoom.');
    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x050403, 1);
    container.appendChild(this.canvas);

    const state = solarStore.getState();
    this.scale = state.scale;
    this.wantRadius = this.overview();
    this.radius = this.wantRadius * 1.5;

    const sphere = new SphereGeometry(1, 72, 48);
    const noise = noiseTexture();
    this.disposables.push(sphere, noise);

    for (const id of BODY_ORDER) {
      const data = BODIES[id];
      const material =
        id === 'sun'
          ? new ShaderMaterial({ vertexShader: BODY_VERTEX, fragmentShader: SUN_FRAGMENT, uniforms: { uNoise: { value: noise }, uA: { value: new Color(data.colours[0]) }, uB: { value: new Color(data.colours[1]) }, uTime: { value: 0 } } })
          : new ShaderMaterial({
              vertexShader: BODY_VERTEX,
              fragmentShader: PLANET_FRAGMENT,
              uniforms: {
                uNoise: { value: noise },
                uType: { value: TYPE[id] },
                uA: { value: new Color(data.colours[0]) },
                uB: { value: new Color(data.colours[1]) },
                uSun: { value: new Vector3(1, 0, 0) },
                uRim: { value: new Color(RIM[id]?.[0] ?? '#000000') },
                uRimStrength: { value: RIM[id]?.[1] ?? 0 },
                uSpot: { value: id === 'jupiter' ? 1 : 0 },
                uTime: { value: 0 },
              },
            });
      const mesh = new Mesh(sphere, material);
      const group = new Group();
      const tilt = new Group();
      tilt.rotation.z = (data.tiltDeg * Math.PI) / 180;
      tilt.add(mesh);
      group.add(tilt);
      this.scene.add(group);
      this.disposables.push(material);
      let orbit: LineLoop | null = null;
      if (id !== 'sun') {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(new Float32Array(360 * 3), 3));
        const line = new LineBasicMaterial({ color: 0xbfae98, transparent: true, opacity: 0.2, depthWrite: false });
        orbit = new LineLoop(geometry, line);
        orbit.frustumCulled = false;
        this.scene.add(orbit);
        this.disposables.push(geometry, line);
      }
      this.bodies.set(id, { id, group, mesh, material, orbit, longitude: null });
    }

    // Saturn's rings sit in its equatorial plane
    const ringGeometry = new RingGeometry(1.24, 2.27, 160);
    this.ringMaterial = new ShaderMaterial({ vertexShader: RING_VERTEX, fragmentShader: RING_FRAGMENT, uniforms: { uNoise: { value: noise }, uSun: { value: new Vector3(1, 0, 0) } }, transparent: true, side: DoubleSide, depthWrite: false });
    const rings = new Mesh(ringGeometry, this.ringMaterial);
    rings.rotation.x = -Math.PI / 2;
    this.bodies.get('saturn')!.mesh.add(rings);
    this.disposables.push(ringGeometry, this.ringMaterial);

    const moonMaterial = new ShaderMaterial({ vertexShader: BODY_VERTEX, fragmentShader: PLANET_FRAGMENT, uniforms: { uNoise: { value: noise }, uType: { value: 0 }, uA: { value: new Color('#6a6662') }, uB: { value: new Color('#b9b5ae') }, uSun: { value: new Vector3(1, 0, 0) }, uRim: { value: new Color(0) }, uRimStrength: { value: 0 }, uSpot: { value: 0 }, uTime: { value: 0 } } });
    this.moon = new Mesh(sphere, moonMaterial);
    this.scene.add(this.moon);
    this.disposables.push(moonMaterial);

    const texture = glowTexture();
    const glowMaterial = new SpriteMaterial({ map: texture, blending: AdditiveBlending, depthWrite: false, depthTest: true, transparent: true });
    this.glow = new Sprite(glowMaterial);
    this.scene.add(this.glow);
    this.disposables.push(texture, glowMaterial);

    this.belt = this.addBelt();
    this.addStars();

    const signalGeometry = new BufferGeometry();
    signalGeometry.setAttribute('position', new BufferAttribute(new Float32Array(6), 3));
    const signalMaterial = new LineBasicMaterial({ color: 0xf5b455, transparent: true, opacity: 0.55, depthWrite: false });
    this.signalLine = new Line(signalGeometry, signalMaterial);
    this.signalLine.frustumCulled = false;
    const dotMaterial = new MeshBasicMaterial({ color: 0xffe0a8 });
    this.signalDot = new Mesh(sphere, dotMaterial);
    this.signalLine.visible = this.signalDot.visible = false;
    this.scene.add(this.signalLine, this.signalDot);
    this.disposables.push(signalGeometry, signalMaterial, dotMaterial);

    this.bind();
    this.resize = new ResizeObserver(() => this.applySize());
    this.resize.observe(container);
    this.applySize();
    this.unsubscribe = solarStore.subscribe((s, prev) => {
      if (s.selected !== prev.selected) this.focus(s.selected);
      if (s.scale !== prev.scale) {
        this.scale = s.scale;
        this.orbitsAt = Number.NaN;
        this.focus(s.selected);
      }
    });
    if (state.selected) this.focus(state.selected);
    // the driver compiles in the background where it can, so arriving here never stalls; nothing is drawn until it has
    this.compiled = this.renderer.compileAsync(this.scene, this.camera).then(() => {
      this.ready = true;
    });
    this.raf = requestAnimationFrame(this.frame);
  }

  /** Back to the whole system. */
  overviewNow(): void {
    this.wantRadius = this.overview();
    this.wantPolar = 0.9;
  }

  private overview(): number {
    const reach = this.scale === 'true' ? 300 : 10 * Math.pow(30, 0.6);
    const narrow = this.width < this.height ? this.height / this.width : 1;
    return reach * 1.62 * Math.min(2.2, narrow);
  }

  private focus(id: BodyId | null): void {
    this.wantRadius = id ? Math.max(sceneRadius(id, this.scale) * (id === 'sun' ? 6 : id === 'saturn' ? 9 : 6.5), 0.0016) : this.overview();
    if (id) this.wantPolar = 1.25;
    if (id && id !== 'sun') {
      // arrive on the day side, a little off the Sun's line so that the shading shows the shape (the nearest turn there)
      const at = this.bodies.get(id)!.group.position;
      const day = Math.atan2(-at.x, -at.z) + 0.6;
      this.wantAzimuth = day + Math.round((this.wantAzimuth - day) / (2 * Math.PI)) * 2 * Math.PI;
    }
  }

  private addBelt(): ShaderMaterial {
    const count = 1300;
    const au = new Float32Array(count);
    const phase = new Float32Array(count);
    const height = new Float32Array(count);
    let seed = 7;
    const next = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
    for (let i = 0; i < count; i++) {
      au[i] = 2.15 + 1.1 * (next() + next()) * 0.5;
      phase[i] = next() * Math.PI * 2;
      height[i] = (next() + next() - 1) * 0.07;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('aAu', new BufferAttribute(au, 1));
    geometry.setAttribute('aPhase', new BufferAttribute(phase, 1));
    geometry.setAttribute('aHeight', new BufferAttribute(height, 1));
    const material = new ShaderMaterial({ vertexShader: BELT_VERTEX, fragmentShader: BELT_FRAGMENT, uniforms: { uYears: { value: 0 }, uTrue: { value: 0 }, uPixel: { value: 1 } }, transparent: true, depthWrite: false });
    const points = new Points(geometry, material);
    points.frustumCulled = false;
    this.scene.add(points);
    this.disposables.push(geometry, material);
    return material;
  }

  private addStars(): void {
    const count = 3200;
    const positions = new Float32Array(count * 3);
    const colours = new Float32Array(count * 3);
    let seed = 99;
    const next = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
    const tints = [new Color('#fff6ea'), new Color('#ffe2b8'), new Color('#ffc99a'), new Color('#eef0ff')];
    for (let i = 0; i < count; i++) {
      const z = next() * 2 - 1;
      const a = next() * Math.PI * 2;
      const s = Math.sqrt(1 - z * z);
      positions.set([6000 * s * Math.cos(a), 6000 * z, 6000 * s * Math.sin(a)], i * 3);
      const b = 0.12 + 0.88 * Math.pow(next(), 4);
      const c = tints[Math.floor(next() * tints.length)]!;
      colours.set([c.r * b, c.g * b, c.b * b], i * 3);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('color', new BufferAttribute(colours, 3));
    const material = new PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, depthWrite: false });
    this.scene.add(new Points(geometry, material));
    this.disposables.push(geometry, material);
  }

  private redrawOrbits(jd: number): void {
    this.orbitsAt = jd;
    const v = new Vector3();
    for (const id of PLANET_IDS) {
      const line = this.bodies.get(id)!.orbit!;
      const attribute = line.geometry.getAttribute('position') as BufferAttribute;
      const orbit = orbitAt(id, jd);
      for (let i = 0; i < 360; i++) {
        toScene(pointOnOrbit(orbit, (i / 360) * Math.PI * 2), this.scale, v);
        attribute.setXYZ(i, v.x, v.y, v.z);
      }
      attribute.needsUpdate = true;
    }
  }

  // ── input ────────────────────────────────────────────────────────────────────────────────
  private bind(): void {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        // a pointer that is already gone cannot be captured
      }
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) this.travelled = 0;
      this.pinch = 0;
    });
    c.addEventListener('pointermove', (e) => {
      const before = this.pointers.get(e.pointerId);
      if (!before) return;
      const now = { x: e.clientX, y: e.clientY };
      this.pointers.set(e.pointerId, now);
      this.travelled += Math.abs(now.x - before.x) + Math.abs(now.y - before.y);
      if (this.pointers.size === 1) this.turn((now.x - before.x) * -0.0055, (now.y - before.y) * -0.0045);
      else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const span = Math.hypot(a!.x - b!.x, a!.y - b!.y);
        if (this.pinch > 0 && span > 0) this.zoom(this.pinch / span);
        this.pinch = span;
        this.travelled += 20;
      }
    });
    const lift = (e: PointerEvent) => {
      if (!this.pointers.delete(e.pointerId)) return;
      this.pinch = 0;
      if (e.type === 'pointerup' && this.travelled < 7 && this.pointers.size === 0) this.pick(e.clientX, e.clientY);
    };
    c.addEventListener('pointerup', lift);
    c.addEventListener('pointercancel', lift);
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom(Math.exp(e.deltaY * 0.0011));
      },
      { passive: false },
    );
    c.addEventListener('keydown', (e) => {
      const turns: Record<string, [number, number]> = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.09], ArrowDown: [0, 0.09] };
      const turn = turns[e.key];
      if (turn) this.turn(...turn);
      else if (e.key === '+' || e.key === '=') this.zoom(0.85);
      else if (e.key === '-' || e.key === '_') this.zoom(1.18);
      else return;
      e.preventDefault();
    });
  }

  private turn(dAzimuth: number, dPolar: number): void {
    this.wantAzimuth += dAzimuth;
    this.wantPolar = Math.min(Math.PI - 0.06, Math.max(0.06, this.wantPolar + dPolar));
  }

  private zoom(factor: number): void {
    const id = solarStore.getState().selected;
    const min = id ? sceneRadius(id, this.scale) * 2.2 : sceneRadius('sun', this.scale) * 2.5;
    this.wantRadius = Math.min(this.overview() * 2.4, Math.max(min, this.wantRadius * factor));
  }

  private pick(clientX: number, clientY: number): void {
    const box = this.canvas.getBoundingClientRect();
    let best: { id: BodyId; d: number } | null = null;
    for (const label of this.labels()) {
      if (!label.visible) continue;
      const d = Math.hypot(clientX - box.left - label.x, clientY - box.top - label.y);
      if (d <= Math.max(22, label.radius + 6) && (!best || d < best.d)) best = { id: label.id, d };
    }
    if (best) solarStore.getState().select(best.id);
  }

  private labels(): Label[] {
    const v = new Vector3();
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    return BODY_ORDER.map((id) => {
      const body = this.bodies.get(id)!;
      const distance = this.camera.position.distanceTo(body.group.position);
      v.copy(body.group.position).project(this.camera);
      const x = ((v.x + 1) / 2) * this.width;
      const y = ((1 - v.y) / 2) * this.height;
      const radius = (sceneRadius(id, this.scale) / Math.max(1e-9, distance * tan)) * (this.height / 2);
      return { id, x, y, radius, visible: v.z > -1 && v.z < 1 && x > -40 && x < this.width + 40 && y > -20 && y < this.height + 20 };
    });
  }

  private applySize(): void {
    this.width = Math.max(1, this.container.clientWidth);
    this.height = Math.max(1, this.container.clientHeight);
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.belt.uniforms['uPixel']!.value = ratio;
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    if (!solarStore.getState().selected) this.wantRadius = this.overview();
  }

  // ── the frame ────────────────────────────────────────────────────────────────────────────
  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.time += dt;

    let state = solarStore.getState();
    if (!state.paused) {
      const jd = state.jd + state.direction * RATES[state.rate]! * dt;
      solarStore.getState().setJd(jd);
      if (jd <= JD_MIN || jd >= JD_MAX) solarStore.setState({ paused: true });
      state = solarStore.getState();
    }
    const running = !state.paused;
    const jd = state.jd;
    if (!(Math.abs(jd - this.orbitsAt) < 3650)) this.redrawOrbits(jd);

    const toSun = new Vector3();
    for (const id of BODY_ORDER) {
      const body = this.bodies.get(id)!;
      if (id === 'sun') body.group.position.set(0, 0, 0);
      else {
        const p = heliocentric(id, jd);
        toScene(p, this.scale, body.group.position);
        toSun.copy(body.group.position).negate().normalize();
        (body.material.uniforms['uSun']!.value as Vector3).copy(toSun);
        if (id === 'saturn') (this.ringMaterial.uniforms['uSun']!.value as Vector3).copy(toSun);
        const longitude = Math.atan2(p.y, p.x);
        if (running && body.longitude !== null && Math.abs(longitude - body.longitude) > Math.PI) {
          const screen = body.group.position.clone().project(this.camera);
          this.events.onLap(id, Math.max(-1, Math.min(1, screen.x)));
        }
        body.longitude = longitude;
        const material = body.orbit!.material as LineBasicMaterial;
        const chosen = state.selected === id;
        material.opacity = chosen ? 0.75 : 0.2;
        material.color.set(chosen ? 0xf5b455 : 0xbfae98);
      }
      // spin is drawn slowly and steadily: at these time rates the real rate would only flicker
      body.mesh.rotation.y += dt * (running ? 0.22 : 0.035) * Math.sign(BODIES[id].rotationHours);
      body.mesh.scale.setScalar(sceneRadius(id, this.scale));
      body.material.uniforms['uTime']!.value = this.time;
    }

    const earth = this.bodies.get('earth')!.group.position;
    const moonAngle = ((jd - J2000) / 27.321661) * Math.PI * 2;
    const moonDistance = this.scale === 'true' ? (384_400 / AU_KM) * 10 : sceneRadius('earth', this.scale) * 2.6;
    this.moon.position.set(earth.x + Math.cos(moonAngle) * moonDistance, earth.y, earth.z - Math.sin(moonAngle) * moonDistance);
    this.moon.scale.setScalar(sceneRadius('earth', this.scale) * 0.273);
    (this.moon.material as ShaderMaterial).uniforms['uSun']!.value.copy(this.moon.position).negate().normalize();

    this.belt.uniforms['uYears']!.value = (jd - J2000) / 365.25;
    this.belt.uniforms['uTrue']!.value = this.scale === 'true' ? 1 : 0;

    // camera
    const follow = state.selected ? this.bodies.get(state.selected)!.group.position : new Vector3();
    const k = 1 - Math.exp(-dt * 3.4);
    this.target.lerp(follow, state.selected && this.target.distanceTo(follow) < this.wantRadius * 0.6 ? 1 : k);
    this.radius = Math.exp(Math.log(this.radius) + (Math.log(this.wantRadius) - Math.log(this.radius)) * k);
    this.azimuth += (this.wantAzimuth - this.azimuth) * k * 1.8;
    this.polar += (this.wantPolar - this.polar) * k * 1.8;
    const s = Math.sin(this.polar);
    this.camera.position.set(this.target.x + this.radius * s * Math.sin(this.azimuth), this.target.y + this.radius * Math.cos(this.polar), this.target.z + this.radius * s * Math.cos(this.azimuth));
    this.camera.near = Math.max(1e-5, this.radius * 0.02);
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();

    // the Sun's glare keeps a minimum size on screen, so it can always be found
    this.glow.scale.setScalar(Math.max(sceneRadius('sun', this.scale) * 7.5, this.camera.position.length() * 0.05));

    this.updateSignal(dt);
    if (this.ready) this.renderer.render(this.scene, this.camera);
    this.events.onFrame(this.labels());
  };

  private updateSignal(dt: number): void {
    const { signal } = solarStore.getState();
    this.signalLine.visible = this.signalDot.visible = signal !== null;
    if (!signal) return;
    const from = this.bodies.get('earth')!.group.position;
    const to = this.bodies.get(signal.to)!.group.position;
    const progress = Math.min(1, signal.progress + dt / SIGNAL_SECONDS);
    const attribute = this.signalLine.geometry.getAttribute('position') as BufferAttribute;
    const head = new Vector3().lerpVectors(from, to, progress);
    attribute.setXYZ(0, from.x, from.y, from.z);
    attribute.setXYZ(1, head.x, head.y, head.z);
    attribute.needsUpdate = true;
    this.signalDot.position.copy(head);
    this.signalDot.scale.setScalar(this.camera.position.distanceTo(head) * 0.005);
    if (progress >= 1) {
      solarStore.getState().setSignal(null);
      this.events.onSignalArrived(signal.to);
    } else solarStore.getState().setSignal({ ...signal, progress });
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.unsubscribe();
    this.resize.disconnect();
    this.canvas.remove();
    // the check on the compiler runs on a timer that still needs these, so they are freed only once it has finished
    void this.compiled.then(() => {
      for (const d of this.disposables) d.dispose();
      this.renderer.dispose();
      this.renderer.forceContextLoss();
    });
  }
}
