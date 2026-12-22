/**
 * Adaptive resolution: a small governor that scales the drawing buffer so a slow GPU degrades gracefully
 * (a softer picture) instead of stuttering. It never changes the physics, only the number of pixels traced.
 *
 * It looks at the *measured* frame interval over one-second windows:
 *   - slower than `slowMs`  -> drop the scale by one step at once (and give the new size a window to settle);
 *   - faster than `fastMs`  -> after `risePatience` such windows in a row, raise it by one step;
 *   - otherwise              -> hold.
 * The caller passes only the intervals between back-to-back drawn frames, so a window is one second of actual drawing:
 * a still picture that is redrawn now and then says nothing about speed and contributes nothing.
 * The scale stays within [min, 1]; the steps are small enough that a change is hard to notice while moving.
 */
export interface AdaptiveOptions {
  min: number;
  slowMs: number;
  fastMs: number;
  stepDown: number;
  stepUp: number;
  risePatience: number;
  windowMs: number;
  minFrames: number;
}

export const ADAPTIVE_DEFAULTS: AdaptiveOptions = {
  min: 0.45,
  slowMs: 34, // below ~30 fps
  fastMs: 19, // sustained above ~52 fps
  stepDown: 0.85,
  stepUp: 1.1,
  risePatience: 6,
  windowMs: 1000,
  minFrames: 3, // so that even a machine drawing 3 – 8 frames a second is helped
};

export class AdaptiveResolution {
  private readonly o: AdaptiveOptions;
  private frames = 0;
  private ms = 0;
  private fastWindows = 0;
  private settle = 0;
  private _scale = 1;

  constructor(options: Partial<AdaptiveOptions> = {}) {
    this.o = { ...ADAPTIVE_DEFAULTS, ...options };
  }

  get scale(): number {
    return this._scale;
  }

  reset(): void {
    this._scale = 1;
    this.frames = 0;
    this.ms = 0;
    this.fastWindows = 0;
    this.settle = 0;
  }

  /**
   * Feed the frames drawn and the wall-clock milliseconds they took. Returns the new scale when it changed,
   * otherwise null. Call as often as you like; a decision is made once a window of `windowMs` has been seen.
   */
  update(frames: number, elapsedMs: number): number | null {
    // A single huge gap (tab hidden, breakpoint) must not look like a slow GPU.
    if (elapsedMs > 4 * this.o.windowMs) {
      this.frames = 0;
      this.ms = 0;
      return null;
    }
    this.frames += frames;
    this.ms += elapsedMs;
    if (this.ms < this.o.windowMs) return null;

    const frames_ = this.frames;
    const frameMs = frames_ > 0 ? this.ms / frames_ : 0;
    this.frames = 0;
    this.ms = 0;

    if (frames_ < this.o.minFrames) {
      this.fastWindows = 0; // too few frames to judge
      return null;
    }
    if (this.settle > 0) {
      this.settle -= 1; // the first window after a resize includes the reallocation
      return null;
    }
    if (frameMs > this.o.slowMs && this._scale > this.o.min + 1e-9) {
      this.fastWindows = 0;
      return this.set(this._scale * this.o.stepDown);
    }
    if (frameMs < this.o.fastMs) {
      this.fastWindows += 1;
      if (this.fastWindows >= this.o.risePatience && this._scale < 1 - 1e-9) {
        this.fastWindows = 0;
        return this.set(this._scale * this.o.stepUp);
      }
    } else {
      this.fastWindows = 0;
    }
    return null;
  }

  private set(scale: number): number | null {
    const next = Math.min(1, Math.max(this.o.min, scale));
    if (Math.abs(next - this._scale) < 1e-9) return null;
    this._scale = next;
    this.settle = 1;
    return next;
  }
}
