import { CameraController } from '../camera/CameraController';
import { getPreset, type CameraPresetId } from '../camera/CameraPresets';
import { degToRad, type OrbitState } from '../camera/orbitMath';
import { KERR_RAY_SETTINGS } from '../physics/geodesics/kerrRay';
import { DISK_PROFILE_PEAK } from '../physics/disk/thinDisk';
import { HOT_SPOTS, HOT_SPOT_TEMPERATURE_BOOST } from '../physics/disk/hotSpots';
import { Experiment, readoutOf, type LaunchSpec } from '../physics/particles/experiment';
import type { VolumeMarker } from '../rendering/experimentVolume';
import { KerrFrameData, KERR_FLUX_TABLE_R_MAX, KERR_FLUX_TABLE_SIZE, SHADOW_TABLE_SIZE } from './kerrFrameData';
import type { ShaderConstants } from '../rendering/materials/BlackHoleMaterial';
import { experimentStore } from '../stores/experimentStore';
import { simulationStore } from '../stores/simulationStore';
import { uiStore } from '../stores/uiStore';
import { AdaptiveResolution } from './adaptiveResolution';
import { BlackHoleRenderer } from './BlackHoleRenderer';
import { FlightController } from './FlightController';
import type { DebugMode, ExperimentFrame, FrameInputs, PilotFrame } from './BlackHoleScene';
import { EXPERIMENT_GAIN, buildExperimentFrame } from './experimentFrame';
import {
  AUTO_ORBIT_RAD_PER_SIM_SECOND,
  DISK_PROFILES,
  DISK_VISUAL_SPIN,
  IMAGE_ORDERS,
  FOV_Y_DEGREES,
  QUALITY_BUDGETS,
  type Telemetry,
} from './SimulationState';

type Store = typeof simulationStore;

/** A gap longer than this between two drawn frames is a stall (tab switch, breakpoint), not a frame time. */
const STALL_MS = 1000;
const TELEMETRY_INTERVAL_MS = 250;

/**
 * Coordinate time of the experiments per simulated second (M/s): the same clock that turns the disk (one second at 1× is
 * DISK_VISUAL_SPIN M of time), so a probe on a circular orbit at the ISCO keeps pace with the gas next to it.
 */
const EXPERIMENT_TIME_PER_SIM_SECOND = DISK_VISUAL_SPIN;
const MAX_FRAME_DT = 0.1;

/** Where the camera rests while the black hole is the living backdrop of a menu screen. */
export type BackdropView = 'title' | 'menu' | 'map';
const BACKDROPS: Record<BackdropView, { distance: number; polarDeg: number; wide: [number, number]; tall: [number, number] }> = {
  title: { distance: 34, polarDeg: 83, wide: [0.24, 0.1], tall: [0, 0.3] },
  menu: { distance: 30, polarDeg: 82, wide: [0.36, 0.02], tall: [0, 0.46] },
  map: { distance: 90, polarDeg: 68, wide: [0.62, 0.5], tall: [0.3, 0.7] },
};
const BACKDROP_DRIFT_RAD_PER_SECOND = 0.014;
/** How the hole looks behind the menus, whatever the observatory is set to: warm, lit, with its light bent. */
const BACKDROP_LOOK = { disk: true, lensing: true, starfield: true, colorScheme: 'blackbody', diskBrightness: 1, diskTemperature: 1, diskOuterRadius: 30, doppler: 0.3, imageOrder: 'all', rotationSpeed: 1, hotSpots: true, turbulence: 1, diskProfile: 'novikov-thorne', glow: 0.35, exposure: 1 } as const;

/** Compile-time loop bound of the GLSL integrator; the quality presets stay below it. */
const SHADER_MAX_STEPS = 512;

/** The numbers the GLSL integrator shares with the CPU reference (single source of truth: the physics layer). */
const SHADER_CONSTANTS: ShaderConstants = {
  angleStep: KERR_RAY_SETTINGS.angleStep,
  radialFraction: KERR_RAY_SETTINGS.radialFraction,
  uExit: 1 / KERR_RAY_SETTINGS.rExit,
  horizonMargin: KERR_RAY_SETTINGS.horizonMargin,
  radialFloor: KERR_RAY_SETTINGS.radialFloor,
  floorOneMinusMu2: KERR_RAY_SETTINGS.floorOneMinusMu2,
  floorLambda: KERR_RAY_SETTINGS.floorLambda,
  poleApproach: KERR_RAY_SETTINGS.poleApproach,
  azimuthStep: KERR_RAY_SETTINGS.azimuthStep,
  floorSpeed: KERR_RAY_SETTINGS.floorSpeed,
  windingSupersample: KERR_RAY_SETTINGS.windingSupersample,
  shadowTableSize: SHADOW_TABLE_SIZE,
  diskPeak: DISK_PROFILE_PEAK,
  maxSteps: SHADER_MAX_STEPS,
  hotSpots: HOT_SPOTS.map((s) => [s.radius, s.azimuth0, s.arcSigma, s.radialSigma] as const),
  fluxTableSize: KERR_FLUX_TABLE_SIZE,
  fluxTableRMax: KERR_FLUX_TABLE_R_MAX,
};

/**
 * Owns the render loop, simulation clock, camera controller and renderer, and bridges them to the
 * store. This is the only module that knows about both the UI state and the renderer; the
 * renderer itself stays free of React and Zustand.
 *
 * The loop renders only when something changed (camera moved, parameter changed, resized, or the
 * disk is rotating while the clock runs) so a paused, still scene costs no GPU time.
 */
export class SimulationController {
  readonly camera: CameraController;

  private readonly container: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: BlackHoleRenderer;
  private readonly store: Store;
  private readonly resizeObserver: ResizeObserver;
  private readonly unsubscribe: () => void;
  private readonly unsubscribeExperiments: () => void;
  private readonly unsubscribeUi: () => void;
  private readonly kerr = new KerrFrameData();

  private raf = 0;
  private running = false;
  private disposed = false;
  private lastNow = 0;
  private simTime = 0;
  private dirty = true;
  private contextLost = false;
  private debugFlatSky = false;

  private windowStart = 0;
  private windowFrames = 0;
  private lastTelemetry = 0;
  private lastFps = 0;
  private lastFrameMs = 0;
  /** Intervals between consecutive drawn frames since the last telemetry: what the adaptive resolution judges. */
  private busyFrames = 0;
  private busyMs = 0;
  private drewLastTick = false;
  private lastFrame: FrameInputs | null = null;
  /** The menu composition on screen (null while the observatory is in use), and the view to give back afterwards. */
  private backdrop: BackdropView | null = null;
  private backdropTime = 0;
  private savedView: OrbitState | null = null;
  /** True while another place covers the observatory: nothing is simulated or drawn. */
  private suspended = false;
  /** Lowers the pixel count when frames are slow and restores it when they are fast (see adaptiveResolution.ts). */
  private readonly adaptive = new AdaptiveResolution();

  /** The first-person game: the ship, the pilot's controls and the missions (Milestone 08). */
  readonly flight: FlightController;
  /** The test bodies launched from the Experiments panel (physics only; drawn through the experiment volume). */
  readonly experiment: Experiment;
  private experimentFrame: ExperimentFrame | null = null;
  private experimentFrameKey = '';
  private debugMarkers: VolumeMarker[] | null = null;
  private debugRevision = 0;

  constructor(container: HTMLElement, store: Store = simulationStore) {
    this.container = container;
    this.store = store;

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'bh-canvas';
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('role', 'application');
    this.canvas.setAttribute(
      'aria-label',
      'Interactive black hole. Drag to orbit, scroll or pinch to zoom, right-drag or two fingers to pan. Arrow keys orbit, plus and minus zoom.',
    );
    this.canvas.dataset['ready'] = 'false';
    container.appendChild(this.canvas);

    try {
      this.renderer = new BlackHoleRenderer(this.canvas, SHADER_CONSTANTS, {
        onContextLost: () => {
          this.contextLost = true;
          this.store.getState().setStatus('context-lost', 'The graphics context was lost. Waiting for the browser to restore it…');
        },
        onContextRestored: () => {
          this.contextLost = false;
          this.dirty = true;
          this.store.getState().setStatus('running');
        },
        onShaderError: (log) => {
          console.error('[singularity] shader build failed:\n' + log);
          this.store.getState().setStatus('error', 'The black-hole shader failed to compile on this GPU. Details are in the browser console.');
        },
      });
    } catch (error) {
      this.canvas.remove();
      throw error;
    }

    this.camera = new CameraController(this.canvas);
    this.camera.setReducedMotion(store.getState().params.reducedMotion);
    this.experiment = new Experiment(this.experimentWorld());

    this.resizeObserver = new ResizeObserver(() => this.applySize());
    this.resizeObserver.observe(container);
    this.applySize();

    this.flight = new FlightController(this.canvas, this.camera, () => {
      this.dirty = true;
    });
    this.unsubscribeUi = uiStore.subscribe((state, prev) => {
      if (state.adaptive !== prev.adaptive && !state.adaptive && this.adaptive.scale !== 1) {
        this.adaptive.reset();
        this.applySize();
      }
      if (state.mode === prev.mode) return;
      if (state.mode === 'flight') this.flight.enterMenu();
      else if (prev.mode === 'flight') this.flight.end();
      this.dirty = true;
    });
    this.unsubscribeExperiments = experimentStore.subscribe((state, prev) => {
      if (state.starRadiusSolar !== prev.starRadiusSolar || state.selectedId !== prev.selectedId) {
        this.syncExperimentWorld();
        this.dirty = true;
      }
    });
    this.unsubscribe = store.subscribe((state, prev) => {
      if (state.params !== prev.params) {
        this.dirty = true;
        if (state.params.spin !== prev.params.spin || state.params.massSolar !== prev.params.massSolar) this.syncExperimentWorld();
        if (state.params.reducedMotion !== prev.params.reducedMotion) {
          this.camera.setReducedMotion(state.params.reducedMotion);
        }
        if (state.params.quality !== prev.params.quality) this.applySize();
      }
    });
  }

  /** Compile shaders, then start the loop. */
  async start(): Promise<void> {
    if (this.running || this.disposed) return;
    try {
      await this.renderer.warmUp();
    } catch (error) {
      console.error('[singularity] shader warm-up failed', error);
    }
    if (this.disposed) return;
    this.running = true;
    this.lastNow = performance.now();
    this.windowStart = this.lastNow;
    this.raf = requestAnimationFrame(this.frame);
    if (this.store.getState().status === 'initializing') this.store.getState().setStatus('running');
  }

  /** Show the black hole as a menu's backdrop (a slow drift, composed beside the text), or give the camera back. */
  setBackdrop(view: BackdropView | null): void {
    if (view === this.backdrop) return;
    if (view && !this.backdrop) this.savedView = { ...this.camera.state };
    this.backdrop = view;
    this.camera.setInputEnabled(view === null);
    this.canvas.tabIndex = view ? -1 : 0;
    // nothing has been drawn yet: start composed rather than flying there
    if (view) this.camera.flyPath([this.backdropOrbit(view)], [1.8], this.lastFrame === null);
    else if (this.savedView) {
      this.camera.flyPath([this.savedView], [1.5], this.lastFrame === null);
      this.savedView = null;
    }
    this.dirty = true;
  }

  setSuspended(on: boolean): void {
    if (on === this.suspended) return;
    this.suspended = on;
    this.drewLastTick = false;
    this.dirty = true;
  }

  private backdropOrbit(view: BackdropView): OrbitState {
    const spec = BACKDROPS[view];
    const [shiftX, shiftY] = this.container.clientWidth >= this.container.clientHeight ? spec.wide : spec.tall;
    return { distance: spec.distance, polar: degToRad(spec.polarDeg), azimuth: this.camera.state.azimuth, shiftX, shiftY };
  }

  flyToPreset(id: CameraPresetId): void {
    this.camera.flyToPreset(getPreset(id));
    this.dirty = true;
  }

  resetCamera(): void {
    this.camera.reset();
    this.dirty = true;
  }

  /** Force a render now and read back pixels (tests / diagnostics). Coordinates: drawing-buffer px, origin top-left. */
  sampleFrame(points: ReadonlyArray<{ x: number; y: number }>): { pixels: number[][]; width: number; height: number } {
    this.renderNow();
    const info = this.renderer.info;
    return {
      pixels: this.renderer.readPixels(points),
      width: info.drawingBufferWidth,
      height: info.drawingBufferHeight,
    };
  }

  /** Force a render, then read one rectangle back in a single call (tests / diagnostics). Flat RGBA, rows top-to-bottom. */
  sampleRegion(x: number, y: number, width: number, height: number): { data: number[]; width: number; height: number } {
    this.renderNow();
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    return { data: Array.from(this.renderer.readRegion(x, y, w, h)), width: w, height: h };
  }

  /** Force a render, then count pixels whose R+G+B exceeds `threshold` using one full-frame read-back (tests / diagnostics). */
  countLitPixels(threshold: number): { lit: number; total: number } {
    this.renderNow();
    const { drawingBufferWidth: w, drawingBufferHeight: h } = this.renderer.info;
    const px = this.renderer.readRegion(0, 0, w, h);
    let lit = 0;
    for (let i = 0; i < px.length; i += 4) {
      if ((px[i] ?? 0) + (px[i + 1] ?? 0) + (px[i + 2] ?? 0) > threshold) lit += 1;
    }
    return { lit, total: w * h };
  }

  /**
   * Diagnostics (tests): count pixels in a box (fractions of the frame, origin top-left) that are
   * 'amber' (the overlay colour: red > green > blue by clear margins) or merely 'lit' (R+G+B > 24).
   * One read-back, analysed inside the page.
   */
  countPixelsIn(box: { x0: number; y0: number; x1: number; y1: number }, kind: 'amber' | 'lit'): { count: number; total: number } {
    this.renderNow();
    const { drawingBufferWidth: w, drawingBufferHeight: h } = this.renderer.info;
    const x0 = Math.max(0, Math.floor(box.x0 * w));
    const y0 = Math.max(0, Math.floor(box.y0 * h));
    const bw = Math.max(1, Math.floor((box.x1 - box.x0) * w));
    const bh = Math.max(1, Math.floor((box.y1 - box.y0) * h));
    const px = this.renderer.readRegion(x0, y0, bw, bh);
    let count = 0;
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i] ?? 0;
      const g = px[i + 1] ?? 0;
      const b = px[i + 2] ?? 0;
      const hit = kind === 'amber' ? r > 110 && r > g + 15 && g > b + 25 : r + g + b > 24;
      if (hit) count += 1;
    }
    return { count, total: bw * bh };
  }

  /**
   * Diagnostics (tests): draw the frame in a data-encoding debug mode straight to the canvas and read back
   * pixels. Mode 2 encodes the deflection angle, mode 3 the radius of the first disk-annulus hit, mode 4 the disk flux F/F_max there, mode 5 its azimuth, mode 6 the frequency-shift factor g there (÷ 8).
   * The next normal frame restores the picture.
   */
  sampleDebug(
    mode: 2 | 3 | 4 | 5 | 6,
    points: ReadonlyArray<{ x: number; y: number }>,
  ): { pixels: number[][]; width: number; height: number; camera: OrbitState; fovY: number; pilot: PilotFrame | null } {
    const frame = this.buildFrame();
    this.renderer.renderDebug(frame, mode as DebugMode);
    const pixels = this.renderer.readPixels(points);
    this.dirty = true;
    const info = this.renderer.info;
    return { pixels, width: info.drawingBufferWidth, height: info.drawingBufferHeight, camera: { ...frame.camera }, fovY: frame.fovY, pilot: frame.pilot ?? null };
  }

  /**
   * Render the current view now and return it as a PNG. The canvas bitmap is copied synchronously
   * inside the same task as the render (the drawing buffer is not preserved between frames).
   */
  captureImage(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      try {
        this.renderNow();
        this.canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The browser could not encode the image.'))), 'image/png');
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  /** Snapshot of the inputs used for the most recent render. */
  get lastFrameInputs(): FrameInputs | null {
    return this.lastFrame;
  }

  setCameraState(state: OrbitState): void {
    this.camera.snapTo(state);
    this.dirty = true;
  }

  // ── experiments ──────────────────────────────────────────────────────────────────────────────

  /** Coordinate time of the experiments, M. */
  get experimentTime(): number {
    return this.simTime * EXPERIMENT_TIME_PER_SIM_SECOND;
  }

  private experimentWorld() {
    const { params } = this.store.getState();
    return { spin: params.spin, massSolar: params.massSolar, starRadiusSolar: experimentStore.getState().starRadiusSolar };
  }

  /** The hole or the star changed: bodies launched around the old one are gone (they belonged to another spacetime). */
  private syncExperimentWorld(): void {
    const had = this.experiment.bodies.length;
    this.experiment.setWorld(this.experimentWorld());
    const gone = had - this.experiment.bodies.length;
    if (gone > 0) uiStore.getState().showNotice(this.experiment.bodies.length === 0 ? 'Test bodies cleared: the black hole or the star changed' : 'Stars cleared: the star size changed');
    this.publishExperiments();
  }

  /** Launch a body now at the present time. Returns an explanation instead of throwing when the launch is impossible. */
  launchExperiment(spec: LaunchSpec): { ok: true; id: number } | { ok: false; message: string } {
    try {
      this.experiment.advanceTo(this.experimentTime);
      const body = this.experiment.launch(spec);
      experimentStore.getState().setProblem(null);
      this.dirty = true;
      this.publishExperiments();
      return { ok: true, id: body.id };
    } catch (error) {
      const message = error instanceof RangeError ? error.message : 'The launch could not be set up';
      experimentStore.getState().setProblem(message);
      return { ok: false, message };
    }
  }

  clearExperiments(): void {
    this.experiment.clear();
    this.dirty = true;
    this.publishExperiments();
  }

  /** Diagnostics only (tests): draw exactly these markers (no physics), or pass null to go back to the experiment's own bodies. */
  setDebugMarkers(markers: VolumeMarker[] | null): void {
    this.debugMarkers = markers;
    this.debugRevision += 1;
    this.experimentFrame = null;
    this.experimentFrameKey = '';
    this.dirty = true;
  }

  private publishExperiments(): void {
    const ex = this.experiment;
    experimentStore.getState().setReadouts(ex.bodies.map(readoutOf), ex.tidalRadiusM, ex.starRadiusM, ex.time);
  }

  private currentExperimentFrame(): ExperimentFrame | null {
    if (this.debugMarkers) {
      const key = `debug:${this.debugRevision}`;
      if (this.experimentFrame?.key !== key) {
        const extent = this.debugMarkers.reduce((m, p) => Math.max(m, Math.hypot(p.x, p.y, p.z) + p.radius), 0);
        this.experimentFrame = { key, markers: this.debugMarkers, trails: [], extent, gain: EXPERIMENT_GAIN };
      }
      return this.experimentFrame;
    }
    const ex = this.experiment;
    if (ex.bodies.length === 0) return null;
    const selected = experimentStore.getState().selectedId;
    const key = `${ex.version}:${ex.time.toFixed(5)}:${selected ?? 0}`;
    if (this.experimentFrame === null || this.experimentFrameKey !== key) {
      this.experimentFrame = buildExperimentFrame(ex, selected);
      this.experimentFrameKey = key;
    }
    return this.experimentFrame;
  }

  /** Diagnostics only (tests): jump the simulation clock so a rotation can be compared at exact instants. */
  setSimulationTime(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('simulation time must be a finite number ≥ 0');
    this.simTime = seconds;
    this.dirty = true;
  }

  /** Diagnostics only (tests): flat grey sky so the analytic shadow edge can be measured. */
  setDebugFlatSky(on: boolean): void {
    this.debugFlatSky = on;
    this.dirty = true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.unsubscribe();
    this.unsubscribeExperiments();
    this.unsubscribeUi();
    this.flight.dispose();
    this.resizeObserver.disconnect();
    this.camera.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }

  // ── internals ───────────────────────────────────────────────────────────────────────────────

  private frame = (now: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);

    const interval = Math.max(0, now - this.lastNow);
    const dt = Math.min(MAX_FRAME_DT, interval / 1000);
    this.lastNow = now;
    if (this.suspended) return;

    const { params } = this.store.getState();
    // Behind a menu the observatory's own clock stands still; the backdrop keeps its own.
    const simDt = params.paused || this.backdrop ? 0 : dt * params.timeScale;
    const drifting = this.backdrop !== null && !params.reducedMotion;
    if (drifting) this.backdropTime += dt;
    // In a flight the ship owns the clock (its coordinate time, on the disk's scale) and the camera.
    const flying = this.flight.active;
    if (flying) {
      this.flight.update(dt);
      this.simTime = this.flight.simSeconds;
    } else {
      this.simTime += simDt;
    }

    const autoDelta = drifting ? dt * BACKDROP_DRIFT_RAD_PER_SECOND : params.autoOrbit ? simDt * AUTO_ORBIT_RAD_PER_SIM_SECOND : 0;
    if (!flying) this.camera.update(dt, autoDelta);

    // The test bodies advance with the same clock as the disk; a frame is only needed while one of them is still moving.
    let experimentMoving = false;
    if (this.experiment.bodies.length > 0 && simDt > 0) {
      this.experiment.advanceTo(this.experimentTime);
      experimentMoving = this.experiment.bodies.some((b) => b.endedAt === null || this.experiment.time - b.endedAt < 12 || b.fragments.some((f) => f.engine.status === 'flying'));
    }

    // Nothing moves on screen when the rotation is frozen, so no frame is needed (the GPU idles).
    const flightMoved = flying && this.flight.consumeChanged();
    const animated = drifting || (params.disk && simDt > 0 && params.rotationSpeed > 0) || experimentMoving || flightMoved;
    let rendered = false;
    if (!this.contextLost && (this.dirty || (!flying && this.camera.moved) || animated)) {
      this.renderNow();
      rendered = true;
    }

    if (rendered) this.windowFrames += 1;
    // Only back-to-back frames say how fast the GPU is: a still scene is drawn now and then, and the gaps mean nothing.
    if (rendered && this.drewLastTick && interval < STALL_MS) {
      this.busyFrames += 1;
      this.busyMs += interval;
    }
    this.drewLastTick = rendered;
    if (now - this.lastTelemetry >= TELEMETRY_INTERVAL_MS) {
      this.publishTelemetry(now);
      if (this.experiment.bodies.length > 0) this.publishExperiments();
    }
  };

  private buildFrame(): FrameInputs {
    const settings = this.store.getState().params;
    const params = this.backdrop ? { ...settings, ...BACKDROP_LOOK } : settings;
    const flight = this.flight.active ? this.flight.frame() : null;
    const cam = flight ? flight.camera : this.camera.state;
    const disk = this.kerr.diskFor(params.spin);
    const shadow = this.kerr.shadowFor(cam, params.spin);
    return {
      camera: cam,
      fovY: flight ? flight.fovY : (FOV_Y_DEGREES * Math.PI) / 180,
      pilot: flight ? flight.pilot : null,
      shadowAngle: shadow.mean,
      spin: params.spin,
      shadowTable: shadow.table,
      fluxTable: disk.fluxTable,
      starfield: params.starfield,
      skyWarm: this.backdrop !== null,
      lensing: params.lensing,
      maxSteps: Math.min(SHADER_MAX_STEPS, QUALITY_BUDGETS[params.quality].maxSteps),
      disk: {
        enabled: params.disk,
        innerRadius: disk.isco,
        outerRadius: params.diskOuterRadius,
        temperature: params.diskTemperature,
        brightness: params.diskBrightness,
        doppler: params.doppler,
        spin: DISK_VISUAL_SPIN * params.rotationSpeed,
        hotSpots: params.hotSpots,
        hotSpotBoost: HOT_SPOT_TEMPERATURE_BOOST,
        hotSpotList: disk.hotSpots,
        profileMode: DISK_PROFILES[params.diskProfile].mode,
        profileGain: params.diskProfile === 'novikov-thorne' ? disk.gain : 1,
        turbulence: params.turbulence,
        imageMode: IMAGE_ORDERS[params.imageOrder].mode,
        colorScheme: params.colorScheme,
      },
      overlays: { rings: params.overlayRings && !this.backdrop, critical: params.overlayCritical && !this.backdrop },
      time: this.backdrop ? this.simTime + this.backdropTime : this.simTime,
      glow: params.glow,
      debugFlatSky: this.debugFlatSky,
      experiment: this.backdrop ? null : this.currentExperimentFrame(),
    };
  }

  private renderNow(): void {
    const { params } = this.store.getState();
    const frame = this.buildFrame();
    this.renderer.render(frame, this.backdrop ? BACKDROP_LOOK.exposure : params.exposure, this.flight.active ? this.flight.overlayFrame() : null);
    this.lastFrame = frame;
    this.dirty = false;
    if (this.canvas.dataset['ready'] !== 'true') this.canvas.dataset['ready'] = 'true';
  }

  private publishTelemetry(now: number): void {
    const elapsed = (now - this.windowStart) / 1000;
    if (elapsed > 0) {
      if (this.windowFrames > 0) {
        this.lastFps = this.windowFrames / elapsed;
        this.lastFrameMs = (elapsed / this.windowFrames) * 1000;
      }
    }
    const idle = this.windowFrames === 0;
    if (uiStore.getState().adaptive && !this.contextLost) {
      const next = this.adaptive.update(this.busyFrames, this.busyMs);
      if (next !== null) this.applySize();
    }
    this.busyFrames = 0;
    this.busyMs = 0;
    const info = this.renderer.info;
    const telemetry: Telemetry = {
      fps: idle ? 0 : this.lastFps,
      frameMs: idle ? 0 : this.lastFrameMs,
      idle,
      width: info.drawingBufferWidth,
      height: info.drawingBufferHeight,
      pixelRatio: info.pixelRatio,
      adaptiveScale: this.adaptive.scale,
      gpu: info.gpu,
      software: info.software,
      simTime: this.simTime,
      camera: { ...this.camera.state },
    };
    this.store.getState().setTelemetry(telemetry);
    this.windowStart = now;
    this.windowFrames = 0;
    this.lastTelemetry = now;
  }

  private applySize(): void {
    const budget = QUALITY_BUDGETS[this.store.getState().params.quality];
    const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
    const pixelRatio = Math.min(dpr, budget.maxPixelRatio) * budget.renderScale * this.adaptive.scale;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w < 1 || h < 1) return;
    this.renderer.resize(w, h, pixelRatio);
    this.dirty = true;
  }
}
