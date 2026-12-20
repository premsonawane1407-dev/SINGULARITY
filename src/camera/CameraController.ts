import {
  angleDelta,
  clamp,
  clampOrbit,
  easeInOutCubic,
  lerpOrbit,
  smoothingFactor,
  wrapAngle,
  zoomDistance,
  type OrbitLimits,
  type OrbitState,
} from './orbitMath';
import { DEFAULT_LIMITS, DEFAULT_ORBIT, type CameraPreset } from './CameraPresets';

const ROTATE_RAD_PER_PX = 0.0055;
const KEY_ROTATE_STEP = 0.09;
const KEY_ZOOM_STEP = 120; // wheel-pixel equivalents
const SMOOTH_RATE = 12; // 1/s — higher is snappier

interface FlightPath {
  keyframes: OrbitState[];
  durations: number[];
  leg: number;
  elapsed: number;
  from: OrbitState;
}

/**
 * Pointer / touch / wheel / keyboard orbit controller around the black hole.
 *
 *   left-drag, one finger ........ orbit
 *   right-drag, middle-drag,
 *   shift+left-drag, two fingers . pan (image-plane shift, see orbitMath.ts)
 *   wheel, pinch, + / − .......... zoom (exponential, clamped)
 *   arrow keys ................... orbit (canvas focused)
 *
 * Input is smoothed with frame-rate independent exponential damping; presets fly along eased paths
 * that any user input cancels. The controller owns no rendering code.
 */
export class CameraController {
  readonly limits: OrbitLimits;

  private readonly element: HTMLElement;
  private target: OrbitState;
  private current: OrbitState;
  private path: FlightPath | null = null;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private dragMode: 'orbit' | 'pan' | null = null;
  private lastPinchDistance = 0;
  private lastCentroid = { x: 0, y: 0 };
  private idleTime = 10;
  private movedThisFrame = true;
  private reducedMotion = false;
  /** False while another controller (the pilot's) owns the canvas: the orbit gestures are then ignored. */
  private inputEnabled = true;
  private readonly disposers: Array<() => void> = [];

  constructor(element: HTMLElement, initial: OrbitState = DEFAULT_ORBIT, limits: OrbitLimits = DEFAULT_LIMITS) {
    this.element = element;
    this.limits = limits;
    this.current = clampOrbit(initial, limits);
    this.target = { ...this.current };
    this.bind();
  }

  /** Smoothed state to render with. Treat as read-only. */
  get state(): Readonly<OrbitState> {
    return this.current;
  }

  /** True when the pointer is down on the canvas. */
  get isInteracting(): boolean {
    return this.pointers.size > 0;
  }

  /** True while a preset flight is in progress. */
  get isFlying(): boolean {
    return this.path !== null;
  }

  /** Seconds since the user last touched the camera (large when never). */
  get idleSeconds(): number {
    return this.idleTime;
  }

  /** Whether the camera changed during the last `update()` — lets the app skip redundant renders. */
  get moved(): boolean {
    return this.movedThisFrame;
  }

  setInputEnabled(enabled: boolean): void {
    this.inputEnabled = enabled;
    if (!enabled) {
      this.pointers.clear();
      this.dragMode = null;
    }
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  /** Fly to an arbitrary list of waypoints (or jump there when `instant`). */
  flyPath(keyframes: OrbitState[], durations: number[], instant = false): void {
    const clamped = keyframes.map((k) => clampOrbit(k, this.limits));
    const last = clamped[clamped.length - 1];
    if (!last) return;
    if (instant || this.reducedMotion) {
      this.path = null;
      this.current = { ...last };
      this.target = { ...last };
      this.movedThisFrame = true;
      return;
    }
    this.path = { keyframes: clamped, durations, leg: 0, elapsed: 0, from: { ...this.current } };
    this.target = { ...this.current };
  }

  flyToPreset(preset: CameraPreset): void {
    this.flyPath(preset.keyframes, preset.durations);
  }

  reset(): void {
    this.flyPath([DEFAULT_ORBIT], [1.4]);
  }

  /** Programmatic state change (tests, deep links). Snaps with no animation. */
  snapTo(state: OrbitState): void {
    this.flyPath([state], [0], true);
  }

  /**
   * Advance the camera. `dt` is real seconds (smoothing); `autoAzimuthDelta` is the orbit drift in
   * radians already scaled by simulation time (so pause / time multiplier affect it).
   */
  update(dt: number, autoAzimuthDelta = 0): Readonly<OrbitState> {
    const before = this.current;
    this.idleTime += dt;

    if (this.path) {
      this.advancePath(dt);
    } else {
      if (autoAzimuthDelta !== 0 && this.idleTime > 1.5 && !this.isInteracting) {
        this.target.azimuth = wrapAngle(this.target.azimuth + autoAzimuthDelta);
      }
      const k = this.reducedMotion ? 1 : smoothingFactor(dt, SMOOTH_RATE);
      const c = this.current;
      const t = this.target;
      this.current = {
        distance: Math.exp(Math.log(c.distance) + (Math.log(t.distance) - Math.log(c.distance)) * k),
        polar: c.polar + (t.polar - c.polar) * k,
        azimuth: wrapAngle(c.azimuth + angleDelta(c.azimuth, t.azimuth) * k),
        shiftX: c.shiftX + (t.shiftX - c.shiftX) * k,
        shiftY: c.shiftY + (t.shiftY - c.shiftY) * k,
      };
    }

    this.movedThisFrame =
      Math.abs(this.current.distance / before.distance - 1) > 1e-6 ||
      Math.abs(this.current.polar - before.polar) > 1e-6 ||
      Math.abs(angleDelta(before.azimuth, this.current.azimuth)) > 1e-6 ||
      Math.abs(this.current.shiftX - before.shiftX) > 1e-6 ||
      Math.abs(this.current.shiftY - before.shiftY) > 1e-6;
    return this.current;
  }

  dispose(): void {
    for (const off of this.disposers) off();
    this.disposers.length = 0;
    this.pointers.clear();
  }

  // ---------------------------------------------------------------------------------------------

  private advancePath(dt: number): void {
    const p = this.path;
    if (!p) return;
    const to = p.keyframes[p.leg];
    const duration = p.durations[p.leg] ?? 1;
    if (!to) {
      this.path = null;
      return;
    }
    p.elapsed += dt;
    const t = duration <= 0 ? 1 : clamp(p.elapsed / duration, 0, 1);
    this.current = lerpOrbit(p.from, to, easeInOutCubic(t));
    this.target = { ...this.current };
    if (t >= 1) {
      p.from = { ...to };
      p.leg += 1;
      p.elapsed = 0;
      if (p.leg >= p.keyframes.length) {
        this.path = null;
        this.current = { ...to };
        this.target = { ...to };
      }
    }
  }

  private userTouched(): void {
    this.idleTime = 0;
    if (this.path) {
      this.path = null;
      this.target = { ...this.current };
    }
  }

  private applyOrbit(dx: number, dy: number): void {
    this.userTouched();
    // Dragging right moves the scene right, i.e. the camera left: that is +azimuth (see orbitBasis).
    this.target = clampOrbit(
      {
        ...this.target,
        azimuth: this.target.azimuth + dx * ROTATE_RAD_PER_PX,
        polar: this.target.polar - dy * ROTATE_RAD_PER_PX,
      },
      this.limits,
    );
  }

  private applyPan(dx: number, dy: number): void {
    this.userTouched();
    const w = Math.max(1, this.element.clientWidth);
    const h = Math.max(1, this.element.clientHeight);
    this.target = clampOrbit(
      { ...this.target, shiftX: this.target.shiftX + (2 * dx) / w, shiftY: this.target.shiftY - (2 * dy) / h },
      this.limits,
    );
  }

  private applyZoom(amount: number): void {
    this.userTouched();
    this.target = { ...this.target, distance: zoomDistance(this.target.distance, amount, this.limits) };
  }

  private bind(): void {
    const el = this.element;
    const on = <K extends keyof HTMLElementEventMap>(
      type: K,
      handler: (e: HTMLElementEventMap[K]) => void,
      options?: AddEventListenerOptions,
    ) => {
      const guarded = (e: Event) => {
        if (this.inputEnabled || type === 'contextmenu') (handler as EventListener)(e);
      };
      el.addEventListener(type, guarded, options);
      this.disposers.push(() => el.removeEventListener(type, guarded, options));
    };

    on('contextmenu', (e) => e.preventDefault());

    on('pointerdown', (e) => {
      el.focus({ preventScroll: true });
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) {
        const wantsPan = e.button === 2 || e.button === 1 || e.shiftKey || e.ctrlKey || e.metaKey;
        this.dragMode = wantsPan ? 'pan' : 'orbit';
      } else if (this.pointers.size === 2) {
        this.dragMode = null; // two-finger gesture handled in pointermove
        const [a, b] = [...this.pointers.values()];
        if (a && b) {
          this.lastPinchDistance = Math.hypot(a.x - b.x, a.y - b.y);
          this.lastCentroid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        }
      }
      this.userTouched();
    });

    on('pointermove', (e) => {
      const prev = this.pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.pointers.size === 1) {
        if (this.dragMode === 'pan') this.applyPan(dx, dy);
        else if (this.dragMode === 'orbit') this.applyOrbit(dx, dy);
      } else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        if (!a || !b) return;
        const pinch = Math.hypot(a.x - b.x, a.y - b.y);
        const centroid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (this.lastPinchDistance > 0 && pinch > 0) {
          this.userTouched();
          const ratio = this.lastPinchDistance / pinch; // fingers apart → ratio < 1 → zoom in
          this.target = {
            ...this.target,
            distance: clamp(this.target.distance * ratio, this.limits.minDistance, this.limits.maxDistance),
          };
        }
        this.applyPan(centroid.x - this.lastCentroid.x, centroid.y - this.lastCentroid.y);
        this.lastPinchDistance = pinch;
        this.lastCentroid = centroid;
      }
    });

    const release = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId);
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      if (this.pointers.size === 0) this.dragMode = null;
      else if (this.pointers.size === 1) {
        // Back to one finger: continue as orbit without a jump.
        this.dragMode = 'orbit';
      }
      this.idleTime = 0;
    };
    on('pointerup', release);
    on('pointercancel', release);

    on(
      'wheel',
      (e) => {
        e.preventDefault();
        let amount = e.deltaY;
        if (e.deltaMode === 1) amount *= 33;
        else if (e.deltaMode === 2) amount *= el.clientHeight;
        if (e.ctrlKey) amount *= 5; // trackpad pinch arrives as ctrl+wheel with small deltas
        this.applyZoom(clamp(amount, -400, 400));
      },
      { passive: false },
    );

    on('keydown', (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      let handled = true;
      switch (e.key) {
        case 'ArrowLeft':
          this.applyOrbit(-KEY_ROTATE_STEP / ROTATE_RAD_PER_PX, 0);
          break;
        case 'ArrowRight':
          this.applyOrbit(KEY_ROTATE_STEP / ROTATE_RAD_PER_PX, 0);
          break;
        case 'ArrowUp':
          this.applyOrbit(0, -KEY_ROTATE_STEP / ROTATE_RAD_PER_PX);
          break;
        case 'ArrowDown':
          this.applyOrbit(0, KEY_ROTATE_STEP / ROTATE_RAD_PER_PX);
          break;
        case '+':
        case '=':
          this.applyZoom(-KEY_ZOOM_STEP);
          break;
        case '-':
        case '_':
          this.applyZoom(KEY_ZOOM_STEP);
          break;
        default:
          handled = false;
      }
      if (handled) e.preventDefault();
    });
  }
}
