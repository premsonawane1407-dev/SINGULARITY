import type { CameraController } from '../camera/CameraController';
import type { OrbitState, Vec3 } from '../camera/orbitMath';
import { FlightAudio } from '../audio/flightAudio';
import { LandmarkTracker, TOUR } from '../game/landmarks';
import { gravitationalTimeSeconds } from '../physics/calculations/constants';
import type { DashData } from '../rendering/ship/cockpitModel';
import type { ShipOverlayFrame } from '../rendering/ship/ShipOverlay';
import { formatDuration } from '../utils/format';
import { LETHAL_TIDE_G, MISSIONS, createMissionRunner, type MissionDef, type MissionId, type MissionRunner, type ShipSnapshot } from '../game/missions';
import { lookBasis, orthonormalise, projectToScreen, turn, turnTowards, type Basis } from '../physics/flight/attitude';
import { viewDirectionInShipFrame } from '../physics/flight/observer';
import { Ship } from '../physics/flight/ship';
import { startState } from '../physics/flight/start';
import { flightStore, type FlightMarker, type FlightView } from '../stores/flightStore';
import { simulationStore } from '../stores/simulationStore';
import type { PilotFrame } from './BlackHoleScene';
import { DISK_VISUAL_SPIN } from './SimulationState';

/**
 * The first-person game (Milestone 08, P-27 – P-29): owns the ship, the pilot's attitude and controls, the mission and the
 * captions. It does not draw anything and does not touch the GPU: SimulationController asks it for the pilot's frame each frame.
 *
 * Clocks: the pilot's controls and the game run in the ship's *proper* time (4.6 M of ship time per real second at 1×, the same as
 * the disk's visual clock far away), so thrust and fuel feel the same everywhere; the distant clock, the disk and any experiment
 * bodies follow the ship's coordinate time. Deep in the well the outside world therefore runs fast, as it should.
 */

/** Vertical field of view of the pilot's camera, degrees. */
export const PILOT_FOV_DEG = 80;
/** M of ship time per real second at 1×. */
export const PROPER_TIME_RATE = DISK_VISUAL_SPIN;
/** Thrust: change of rapidity per M of ship time (c/M). */
export const THRUST = 0.05;
/** Afterburner multiplier (Shift). */
export const BOOST = 3;
/** Largest coordinate-time step of one physics sub-step, M (keeps a burn a series of small ones). */
const MAX_COORD_STEP = 0.6;
const MAX_SUBSTEPS = 14;
const MOUSE_RAD_PER_PX = 0.0022;
const ROLL_RATE = 1.3;
const TRACK_RATE = 2.4;
const PUBLISH_INTERVAL = 1 / 15;
const CAPTION_SECONDS = 6.5;
/** The chase camera follows the ship's attitude with this time constant, seconds. */
const CHASE_LAG = 0.22;

type Keys = ReadonlySet<string>;

const len = (a: Vec3) => Math.hypot(a.x, a.y, a.z);
const unit = (a: Vec3): Vec3 => {
  const n = len(a);
  return n > 0 ? { x: a.x / n, y: a.y / n, z: a.z / n } : { x: 0, y: 0, z: -1 };
};
const scaled = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const dotp = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;

export interface FlightFrame {
  camera: OrbitState;
  pilot: PilotFrame;
  fovY: number;
  /** Simulation seconds that give the ship's coordinate time on the disk's clock. */
  time: number;
}

export class FlightController {
  ship: Ship | null = null;
  attitude: Basis = lookBasis({ x: 0, y: 0, z: -1 });
  /** The camera's basis: the ship's own in the cockpit, the ship's a moment ago behind it (it lags a little, so the ship is seen to turn). */
  viewBasis: Basis = lookBasis({ x: 0, y: 0, z: -1 });
  private boosting = false;

  private readonly audio = new FlightAudio();
  private readonly keys = new Set<string>();
  private def: MissionDef | null = null;
  private runner: MissionRunner | null = null;
  private tracker: LandmarkTracker | null = null;
  private saved: { spin: number; massSolar: number } | null = null;
  private lookDx = 0;
  private lookDy = 0;
  private bound = false;
  private autopilot = false;
  private tourCaption = 0;
  private captionUntil = 0;
  private captionCounter = 0;
  private sincePublish = 1;
  private clock = 0;
  /** Real seconds since the flight began (for the captions). */
  private realTime = 0;
  private changed = true;
  private fadeLevel = 0;
  private lastThrust = 0;
  private readonly disposers: Array<() => void> = [];

  constructor(
    private readonly canvas: HTMLElement,
    private readonly camera: CameraController,
    private readonly onChange: () => void,
  ) {}

  // ── life cycle ───────────────────────────────────────────────────────────────────────────────

  /** Whether a flight (not just the menu) is in progress: the picture is then the pilot's. */
  get active(): boolean {
    return this.ship !== null && flightStore.getState().phase !== 'menu';
  }

  /** The disk's clock for the present moment of the flight, seconds. */
  get simSeconds(): number {
    return this.ship ? this.ship.t / DISK_VISUAL_SPIN : 0;
  }

  /** Something moved or turned since the last call: a new frame is needed even when the game is paused. */
  consumeChanged(): boolean {
    const c = this.changed;
    this.changed = false;
    return c;
  }

  /** Called on entering the Flight mode: the menu is shown over the observatory. */
  enterMenu(): void {
    flightStore.getState().patch({ phase: 'menu', mission: null, readouts: null, caption: null, fade: 0, paused: false, autopilot: false, tracking: 'none' });
  }

  /** Start a mission or the tour. Must be called from a user gesture (it starts the sound). */
  begin(id: MissionId | 'tour'): void {
    const tour = id === 'tour';
    const def: MissionDef = tour
      ? { id: 'free', title: TOUR.title, tagline: '', brief: [], world: TOUR.world, start: TOUR.start, fuel: 6, hints: [] }
      : MISSIONS[id];
    const sim = simulationStore.getState();
    if (!this.saved) this.saved = { spin: sim.params.spin, massSolar: sim.params.massSolar };
    sim.setSpin(def.world.spin);
    sim.setMass(def.world.massSolar);
    sim.setLensing(true);
    sim.setDisk(true);
    sim.setStarfield(true);
    sim.setPaused(false);

    const start = startState(def.start, def.world.spin);
    this.def = def;
    this.ship = new Ship({ spin: def.world.spin, fuel: def.fuel }, { position: start.position, beta: start.beta });
    this.attitude = lookBasis(scaled(start.position, -1));
    this.viewBasis = this.attitude;
    this.runner = tour ? null : createMissionRunner(def);
    this.tracker = new LandmarkTracker(def.world.spin);
    this.autopilot = tour;
    this.tourCaption = 0;
    this.captionUntil = 0;
    this.fadeLevel = 0;
    this.clock = 0;
    this.realTime = 0;
    this.lookDx = this.lookDy = 0;
    this.keys.clear();
    this.camera.setInputEnabled(false);
    this.bind();
    if (flightStore.getState().soundOn) this.audio.start();
    flightStore.getState().patch({
      phase: 'flying',
      missionId: id,
      autopilot: tour,
      mission: null,
      caption: null,
      fade: 0,
      paused: false,
      hintIndex: -1,
      tracking: tour ? 'hole' : 'none',
      view: tour ? 'chase' : 'cockpit',
    });
    this.changed = true;
    this.publish(true);
    this.onChange();
  }

  /** Leave the flight: the observatory gets its camera, spin and mass back. */
  end(): void {
    this.unbind();
    this.audio.silence();
    this.ship = null;
    this.runner = null;
    this.keys.clear();
    this.camera.setInputEnabled(true);
    if (this.saved) {
      const sim = simulationStore.getState();
      sim.setSpin(this.saved.spin);
      sim.setMass(this.saved.massSolar);
      this.saved = null;
    }
    flightStore.getState().patch({ phase: 'menu', readouts: null, mission: null, caption: null, fade: 0, autopilot: false, tracking: 'none', pointerLocked: false, thrusting: false });
    this.changed = true;
    this.onChange();
  }

  restart(): void {
    const id = flightStore.getState().missionId;
    this.begin(id);
  }

  /** Stop the autopilot of the tour and fly the same ship by hand (the tank is full). */
  takeControls(): void {
    if (!this.autopilot || !this.ship) return;
    this.autopilot = false;
    this.ship.fuel = this.ship.fuelStart;
    flightStore.getState().patch({ autopilot: false, tracking: 'none', missionId: 'free', phase: 'flying' });
    this.runner = createMissionRunner(MISSIONS.free);
  }

  dispose(): void {
    this.unbind();
    this.audio.dispose();
  }

  // ── input ────────────────────────────────────────────────────────────────────────────────────

  setTracking(mode: 'none' | 'hole' | 'prograde'): void {
    flightStore.getState().patch({ tracking: flightStore.getState().tracking === mode ? 'none' : mode });
  }

  setSound(on: boolean): void {
    flightStore.getState().patch({ soundOn: on });
    if (on) this.audio.start();
    this.audio.setMuted(!on);
  }

  togglePause(): void {
    const sim = simulationStore.getState();
    sim.setPaused(!sim.params.paused);
    flightStore.getState().patch({ paused: simulationStore.getState().params.paused });
  }

  /**
   * Diagnostics only (tests): put the ship somewhere with a given velocity relative to the local frame (and optionally a view
   * direction), keeping its world and tank. The clocks restart.
   */
  placeShip(position: Vec3, beta: Vec3, forward?: Vec3): void {
    const old = this.ship;
    if (!old) return;
    this.ship = new Ship({ spin: old.spin, fuel: old.fuelStart }, { position, beta });
    if (forward) this.attitude = lookBasis(forward);
    this.viewBasis = this.attitude;
    this.changed = true;
    this.onChange();
  }

  /** Turn by the given angles now (the mouse, and the tests). */
  look(yawRad: number, pitchRad: number): void {
    this.lookDx += yawRad / MOUSE_RAD_PER_PX;
    this.lookDy += -pitchRad / MOUSE_RAD_PER_PX;
  }

  /** Press or release a key as the keyboard would (event.code); used by the keyboard handlers and the tests. */
  setKey(code: string, down: boolean): void {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
    if (down) this.onKeyDown(code);
  }

  private onKeyDown(code: string): void {
    const store = flightStore.getState();
    switch (code) {
      case 'KeyT':
        this.setTracking('hole');
        break;
      case 'KeyG':
        this.setTracking('prograde');
        break;
      case 'KeyV':
        this.toggleView();
        break;
      case 'KeyP':
        this.togglePause();
        break;
      case 'KeyM':
        this.setSound(!store.soundOn);
        break;
      case 'KeyI':
        this.showHint();
        break;
      default:
        break;
    }
    if (this.autopilot && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyX', 'Space', 'KeyC'].includes(code)) this.takeControls();
  }

  setView(view: FlightView): void {
    flightStore.getState().patch({ view });
    if (view === 'cockpit') this.viewBasis = this.attitude;
    this.changed = true;
    this.onChange();
  }

  toggleView(): void {
    this.setView(flightStore.getState().view === 'cockpit' ? 'chase' : 'cockpit');
  }

  /** Show the next hint of the mission. */
  showHint(): void {
    const hints = this.def?.hints ?? [];
    if (hints.length === 0) return;
    const store = flightStore.getState();
    store.patch({ hintIndex: (store.hintIndex + 1) % hints.length });
  }

  private bind(): void {
    if (this.bound) return;
    this.bound = true;
    const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
    const down = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || isTyping(e.target) || e.repeat) return;
      if (flightStore.getState().phase === 'menu') return;
      if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyC', 'KeyQ', 'KeyE', 'KeyX'].includes(e.code)) e.preventDefault();
      this.setKey(e.code, true);
    };
    const up = (e: KeyboardEvent) => this.keys.delete(e.code);
    const blur = () => this.keys.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    const el = this.canvas;
    // A finger reports positions reliably in every browser, movementX does not; so touch looking is done from positions.
    let finger: { id: number; x: number; y: number } | null = null;
    const pointerDown = (e: PointerEvent) => {
      if (flightStore.getState().phase === 'menu') return;
      el.focus({ preventScroll: true });
      if (e.pointerType === 'touch') {
        finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
        return;
      }
      if (document.pointerLockElement !== el) void (el.requestPointerLock?.() as Promise<void> | undefined)?.catch?.(() => undefined);
    };
    const pointerMove = (e: PointerEvent) => {
      if (flightStore.getState().phase === 'menu') return;
      if (e.pointerType === 'touch') {
        if (finger?.id !== e.pointerId) return;
        this.lookDx += e.clientX - finger.x;
        this.lookDy += e.clientY - finger.y;
        finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
        return;
      }
      if (document.pointerLockElement === el || e.buttons > 0) {
        this.lookDx += e.movementX;
        this.lookDy += e.movementY;
      }
    };
    const lockChange = () => flightStore.getState().patch({ pointerLocked: document.pointerLockElement === el });
    el.addEventListener('pointerdown', pointerDown);
    el.addEventListener('pointermove', pointerMove);
    document.addEventListener('pointerlockchange', lockChange);
    this.disposers.push(
      () => window.removeEventListener('keydown', down),
      () => window.removeEventListener('keyup', up),
      () => window.removeEventListener('blur', blur),
      () => el.removeEventListener('pointerdown', pointerDown),
      () => el.removeEventListener('pointermove', pointerMove),
      () => document.removeEventListener('pointerlockchange', lockChange),
    );
  }

  private unbind(): void {
    for (const off of this.disposers) off();
    this.disposers.length = 0;
    this.bound = false;
    if (typeof document !== 'undefined' && document.pointerLockElement === this.canvas) document.exitPointerLock?.();
  }

  // ── per frame ────────────────────────────────────────────────────────────────────────────────

  /** Advance the flight by `dt` real seconds. */
  update(dt: number): void {
    const ship = this.ship;
    if (!ship || flightStore.getState().phase === 'menu') return;
    const sim = simulationStore.getState();
    const paused = sim.params.paused;
    const keys: Keys = this.keys;
    const store = flightStore.getState();
    this.realTime += dt;

    // — attitude
    const rollInput = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
    const mouse = this.autopilot ? { yaw: 0, pitch: 0 } : { yaw: this.lookDx * MOUSE_RAD_PER_PX, pitch: -this.lookDy * MOUSE_RAD_PER_PX };
    this.lookDx = this.lookDy = 0;
    const roll = this.autopilot ? 0 : rollInput * ROLL_RATE * dt;
    let tracking = store.tracking;
    if (tracking !== 'none' && !this.autopilot && (mouse.yaw !== 0 || mouse.pitch !== 0 || roll !== 0)) {
      tracking = 'none';
      store.patch({ tracking });
    }
    if (tracking !== 'none') {
      const b = ship.beta;
      const wanted = tracking === 'hole' ? this.autopilot ? this.tourLook(ship) : scaled(ship.position, -1) : len(b) > 1e-4 ? b : scaled(ship.position, -1);
      this.attitude = turnTowards(this.attitude, wanted, TRACK_RATE * dt);
    }
    if (mouse.yaw !== 0 || mouse.pitch !== 0 || roll !== 0) {
      this.attitude = turn(this.attitude, mouse.yaw, mouse.pitch, roll);
      this.changed = true;
    }

    // the camera: fixed to the ship in the cockpit, a moment behind it in the chase view
    if (store.view === 'cockpit') this.viewBasis = this.attitude;
    else {
      const k = 1 - Math.exp(-dt / CHASE_LAG);
      const a = this.attitude;
      const v = this.viewBasis;
      const mix = (p: Vec3, q: Vec3): Vec3 => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, z: p.z + (q.z - p.z) * k });
      this.viewBasis = orthonormalise({ right: v.right, up: mix(v.up, a.up), forward: mix(v.forward, a.forward) });
      if (k > 1e-4) this.changed = true;
    }

    // — motion
    const axis = {
      x: (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0),
      y: (keys.has('Space') ? 1 : 0) - (keys.has('KeyC') ? 1 : 0),
      z: (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0),
    };
    const braking = keys.has('KeyX');
    const wantsThrust = !this.autopilot && (axis.x !== 0 || axis.y !== 0 || axis.z !== 0 || braking);
    const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') ? BOOST : 1;
    let thrusting = false;
    if (!paused && ship.status === 'flying') {
      const scale = dt * sim.params.timeScale * PROPER_TIME_RATE * (this.autopilot ? TOUR.rate / PROPER_TIME_RATE : 1);
      let remaining = scale;
      let guard = 0;
      while (remaining > 1e-9 && ship.status === 'flying' && guard++ < MAX_SUBSTEPS) {
        const dil = Math.max(1, ship.timeDilation);
        const tau0 = ship.tau;
        ship.advanceTo(ship.t + Math.min(remaining * dil, MAX_COORD_STEP));
        const used = ship.tau - tau0;
        if (!(used > 0)) break;
        remaining -= used;
        if (wantsThrust && ship.fuel > 0) {
          const b = this.attitude;
          let spent = 0;
          if (braking) spent = ship.brake(THRUST * boost, used);
          else {
            const dir = { x: b.right.x * axis.x + b.up.x * axis.y + b.forward.x * axis.z, y: b.right.y * axis.x + b.up.y * axis.y + b.forward.y * axis.z, z: b.right.z * axis.x + b.up.z * axis.y + b.forward.z * axis.z };
            spent = ship.thrust(dir, THRUST * boost, used);
          }
          if (spent > 0) thrusting = true;
        }
      }
      this.clock += scale;
      this.changed = true;
    }
    this.lastThrust += ((thrusting ? 1 : 0) - this.lastThrust) * Math.min(1, dt * 8);
    this.boosting = thrusting && boost > 1;
    if (this.lastThrust > 0.01 && store.view === 'chase') this.changed = true;

    // — game rules
    const snap = this.snapshot(ship);
    const mission = this.runner?.update(snap) ?? null;
    if (this.tracker) {
      for (const l of this.tracker.update(ship.r, ship.mu)) this.say(l.title, l.text, CAPTION_SECONDS);
    }
    if (this.autopilot) this.runTour(ship);
    const horizonEnd = ship.status === 'horizon' || ship.status === 'lost';
    if (horizonEnd) this.fadeLevel = Math.min(1, this.fadeLevel + dt / 3);
    if (snap.tideG > LETHAL_TIDE_G && this.def?.id !== 'free') this.fadeLevel = Math.min(1, this.fadeLevel + dt / 1.2);
    const ended = (mission && mission.status !== 'active') || (this.autopilot && (horizonEnd || ship.tau > TOUR.endTau));
    if (ended && store.phase === 'flying') store.patch({ phase: 'ended' });
    if (store.caption && this.realTime > this.captionUntil) store.patch({ caption: null });

    // — instruments and sound
    this.sincePublish += dt;
    if (this.sincePublish >= PUBLISH_INTERVAL || ended) this.publish(false, mission, thrusting);
    if (this.audio.running) {
      const depth = Math.max(0, Math.min(1, 1 - (ship.altitude / 12)));
      this.audio.update({ thrust: this.lastThrust, speed: ship.speed, depth: depth * depth, dilation: ship.timeDilation, tide: Math.min(1, snap.tideG / LETHAL_TIDE_G) });
    }
  }

  private snapshot(ship: Ship): ShipSnapshot {
    const p = ship.position;
    const mass = this.def?.world.massSolar ?? 4.3e6;
    return {
      status: ship.status,
      r: ship.r,
      altitude: ship.altitude,
      azimuth: Math.atan2(p.z, p.x),
      t: ship.t,
      tau: ship.tau,
      speed: ship.speed,
      fuelFraction: ship.fuelFraction,
      tideG: ship.status === 'horizon' ? 0 : ship.tide(mass).g,
      orbitRMin: ship.orbitRange.rMin,
      orbitRMax: ship.orbitRange.rMax,
    };
  }

  private say(title: string | null, text: string, seconds: number): void {
    const store = flightStore.getState();
    this.captionCounter += 1;
    this.captionUntil = this.realTime + seconds;
    store.patch({ caption: { id: this.captionCounter, title, text, seconds } });
  }

  /** The tour: timed captions, and a camera that watches the hole with a slow sway. */
  private runTour(ship: Ship): void {
    const next = TOUR.captions[this.tourCaption];
    if (next && ship.tau >= next.tau) {
      this.say(null, next.text, next.seconds);
      this.tourCaption += 1;
    }
  }

  private tourLook(ship: Ship): Vec3 {
    const toHole = unit(scaled(ship.position, -1));
    const b = this.attitude;
    const phase = ship.tau * 0.045;
    const sway = 0.16 * Math.sin(phase);
    const lift = 0.07 * Math.sin(phase * 0.63 + 1);
    return unit({
      x: toHole.x + b.right.x * sway + b.up.x * lift,
      y: toHole.y + b.right.y * sway + b.up.y * lift,
      z: toHole.z + b.right.z * sway + b.up.z * lift,
    });
  }

  private marker(dir: Vec3, tanHalf: number, aspect: number): FlightMarker {
    const p = projectToScreen(dir, this.viewBasis, tanHalf, aspect);
    return { x: p.x, y: p.y, front: p.front };
  }

  private publish(force: boolean, mission: ReturnType<MissionRunner['update']> | null = null, thrusting = false): void {
    const ship = this.ship;
    if (!ship) return;
    this.sincePublish = 0;
    const store = flightStore.getState();
    const mass = this.def?.world.massSolar ?? 4.3e6;
    const beta = ship.beta;
    const tanHalf = Math.tan((PILOT_FOV_DEG * Math.PI) / 360);
    const aspect = this.canvas.clientWidth > 0 && this.canvas.clientHeight > 0 ? this.canvas.clientWidth / this.canvas.clientHeight : 16 / 9;
    const speed = len(beta);
    const holeDir = viewDirectionInShipFrame(unit(scaled(ship.position, -1)), beta);
    const forwardDir = speed > 1e-4 ? unit(beta) : { x: 0, y: 0, z: 0 };
    const markers = {
      prograde: speed > 1e-3 ? this.marker(forwardDir, tanHalf, aspect) : { x: 0, y: 0, front: false },
      retrograde: speed > 1e-3 ? this.marker(scaled(forwardDir, -1), tanHalf, aspect) : { x: 0, y: 0, front: false },
      hole: this.marker(holeDir, tanHalf, aspect),
    };
    store.patch({
      readouts: {
        r: ship.r,
        altitude: ship.altitude,
        speed,
        gamma: ship.gamma,
        dilation: ship.timeDilation,
        tau: ship.tau,
        t: ship.t,
        fuel: ship.fuelFraction,
        tideG: ship.status === 'horizon' ? 0 : ship.tide(mass).g,
        status: ship.status,
      },
      mission: mission ?? (force ? null : store.mission),
      markers,
      thrusting,
      fade: this.fadeLevel,
      paused: simulationStore.getState().params.paused,
    });
  }

  // ── what the renderer needs ──────────────────────────────────────────────────────────────────

  /** The ship drawn over the picture (the inside, or the shuttle from behind), or null when no flight is on. */
  overlayFrame(): ShipOverlayFrame | null {
    const ship = this.ship;
    const store = flightStore.getState();
    if (!ship || store.phase === 'menu') return null;
    const vb = this.viewBasis;
    const a = this.attitude;
    const inCamera = (v: Vec3): Vec3 => ({ x: dotp(v, vb.right), y: dotp(v, vb.up), z: dotp(v, vb.forward) });
    const r = store.readouts;
    const secondsPerM = gravitationalTimeSeconds(this.def?.world.massSolar ?? 4.3e6);
    const dash: DashData | null = r
      ? {
          distance: r.r.toFixed(r.r < 10 ? 2 : 1),
          altitude: r.altitude.toFixed(r.altitude < 10 ? 2 : 1),
          speed: r.speed.toFixed(r.speed < 0.995 ? 3 : 5),
          gamma: r.gamma.toFixed(r.gamma < 10 ? 2 : 1),
          dilation: r.dilation.toFixed(r.dilation < 10 ? 2 : 1),
          aboard: formatDuration(r.tau * secondsPerM),
          outside: formatDuration(r.t * secondsPerM),
          tide: r.tideG < 0.01 ? '< 0.01' : r.tideG < 100 ? r.tideG.toFixed(1) : String(Math.round(r.tideG)),
          fuel: r.fuel,
          engine: store.thrusting,
          auto: store.autopilot,
          tideWarn: r.tideG > 20,
          fuelLow: r.fuel < 0.15,
          depth: Math.max(0, Math.min(1, (r.altitude / 100))),
        }
      : null;
    const toHole = viewDirectionInShipFrame(unit(scaled(ship.position, -1)), ship.beta);
    return {
      view: store.view,
      fovY: (PILOT_FOV_DEG * Math.PI) / 180,
      axes: { right: inCamera(a.right), up: inCamera(a.up), forward: inCamera(a.forward) },
      holeDir: inCamera(toHole),
      holeLight: Math.max(0, Math.min(1, 14 / ship.r)),
      thrust: this.lastThrust,
      boost: this.boosting,
      time: this.realTime,
      dash,
    };
  }

  /** The pilot's frame, or null when no flight is on. */
  frame(): FlightFrame | null {
    const ship = this.ship;
    if (!ship || flightStore.getState().phase === 'menu') return null;
    const p = ship.position;
    const r = ship.r;
    return {
      camera: { distance: r, polar: Math.acos(Math.max(-1, Math.min(1, p.y / r))), azimuth: Math.atan2(p.z, p.x), shiftX: 0, shiftY: 0 },
      pilot: { beta: ship.beta, look: { right: this.viewBasis.right, up: this.viewBasis.up, forward: this.viewBasis.forward } },
      fovY: (PILOT_FOV_DEG * Math.PI) / 180,
      time: this.simSeconds,
    };
  }
}
