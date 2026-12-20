import { CameraController } from '../camera/CameraController';
import { getPreset, type CameraPresetId } from '../camera/CameraPresets';
import type { OrbitState } from '../camera/orbitMath';
import { KERR_RAY_SETTINGS } from '../physics/geodesics/kerrRay';
import { DISK_PROFILE_PEAK } from '../physics/disk/thinDisk';
import { HOT_SPOTS, HOT_SPOT_TEMPERATURE_BOOST } from '../physics/disk/hotSpots';
import { KerrFrameData, KERR_FLUX_TABLE_R_MAX, KERR_FLUX_TABLE_SIZE, SHADOW_TABLE_SIZE } from './kerrFrameData';
import type { ShaderConstants } from '../rendering/materials/BlackHoleMaterial';
import { simulationStore } from '../stores/simulationStore';
import { BlackHoleRenderer } from './BlackHoleRenderer';
import type { DebugMode, FrameInputs } from './BlackHoleScene';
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

const TELEMETRY_INTERVAL_MS = 250;
const MAX_FRAME_DT = 0.1;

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
  private lastFrame: FrameInputs | null = null;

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

    this.resizeObserver = new ResizeObserver(() => this.applySize());
    this.resizeObserver.observe(container);
    this.applySize();

    this.unsubscribe = store.subscribe((state, prev) => {
      if (state.params !== prev.params) {
        this.dirty = true;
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
   * pixels. Mode 2 encodes the deflection angle, mode 3 the radius of the first disk-annulus hit, mode 4 the disk flux F/F_max there, mode 5 its azimuth.
   * The next normal frame restores the picture.
   */
  sampleDebug(
    mode: 2 | 3 | 4 | 5,
    points: ReadonlyArray<{ x: number; y: number }>,
  ): { pixels: number[][]; width: number; height: number; camera: OrbitState; fovY: number } {
    const frame = this.buildFrame();
    this.renderer.renderDebug(frame, mode as DebugMode);
    const pixels = this.renderer.readPixels(points);
    this.dirty = true;
    const info = this.renderer.info;
    return { pixels, width: info.drawingBufferWidth, height: info.drawingBufferHeight, camera: { ...frame.camera }, fovY: frame.fovY };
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
    this.resizeObserver.disconnect();
    this.camera.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }

  // ── internals ───────────────────────────────────────────────────────────────────────────────

  private frame = (now: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);

    const dt = Math.min(MAX_FRAME_DT, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;

    const { params } = this.store.getState();
    const simDt = params.paused ? 0 : dt * params.timeScale;
    this.simTime += simDt;

    const autoDelta = params.autoOrbit ? simDt * AUTO_ORBIT_RAD_PER_SIM_SECOND : 0;
    this.camera.update(dt, autoDelta);

    // Nothing moves on screen when the rotation is frozen, so no frame is needed (the GPU idles).
    const animated = params.disk && simDt > 0 && params.rotationSpeed > 0;
    let rendered = false;
    if (!this.contextLost && (this.dirty || this.camera.moved || animated)) {
      this.renderNow();
      rendered = true;
    }

    if (rendered) this.windowFrames += 1;
    if (now - this.lastTelemetry >= TELEMETRY_INTERVAL_MS) this.publishTelemetry(now);
  };

  private buildFrame(): FrameInputs {
    const { params } = this.store.getState();
    const cam = this.camera.state;
    const disk = this.kerr.diskFor(params.spin);
    const shadow = this.kerr.shadowFor(cam, params.spin);
    return {
      camera: cam,
      fovY: (FOV_Y_DEGREES * Math.PI) / 180,
      shadowAngle: shadow.mean,
      spin: params.spin,
      shadowTable: shadow.table,
      fluxTable: disk.fluxTable,
      starfield: params.starfield,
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
      overlays: { rings: params.overlayRings, critical: params.overlayCritical },
      time: this.simTime,
      glow: params.glow,
      debugFlatSky: this.debugFlatSky,
    };
  }

  private renderNow(): void {
    const { params } = this.store.getState();
    const frame = this.buildFrame();
    this.renderer.render(frame, params.exposure);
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
    const info = this.renderer.info;
    const telemetry: Telemetry = {
      fps: idle ? 0 : this.lastFps,
      frameMs: idle ? 0 : this.lastFrameMs,
      idle,
      width: info.drawingBufferWidth,
      height: info.drawingBufferHeight,
      pixelRatio: info.pixelRatio,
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
    const pixelRatio = Math.min(dpr, budget.maxPixelRatio) * budget.renderScale;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w < 1 || h < 1) return;
    this.renderer.resize(w, h, pixelRatio);
    this.dirty = true;
  }
}
