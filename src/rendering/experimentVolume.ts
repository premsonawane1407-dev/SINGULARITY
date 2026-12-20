import { ClampToEdgeWrapping, Data3DTexture, LinearFilter, RGBAFormat, UnsignedByteType } from 'three';

/**
 * The experiment volume (decision P-25): the markers and trails of the experiments painted into a small 3-D texture that the
 * ray tracer samples along every curved ray. That is how a probe, a photon or a torn star is lensed *exactly* like everything else —
 * its Einstein ring, its second image behind the hole, its occlusion by the disk and the shadow all come out of the same
 * integration, instead of being drawn on top of the picture as 2-D sprites.
 *
 * The box is centred on the hole, edge 2·half, and holds SIZE³ RGBA8 voxels:
 *   rgb = Σ colour·density   (premultiplied emission colour)
 *   a   = Σ density          (extinction density, 0 … 1)
 * A marker is a Gaussian blob; a trail is a string of small ones that fade with age. Everything is a *snapshot* at one
 * instant of coordinate time: there is no light-travel delay and no redshift of the markers (labelled in the UI).
 */

export const VOLUME_SIZE = 96;

export interface VolumeMarker {
  x: number;
  y: number;
  z: number;
  /** Physical radius, M; drawn no smaller than the display minimum (about one voxel). */
  radius: number;
  /** Linear colour, each channel 0 … 1. */
  color: readonly [number, number, number];
  /** Density multiplier (1 = a solid core). */
  intensity: number;
}

export interface VolumeTrail {
  /** xyz triples, oldest first. */
  points: ArrayLike<number>;
  count: number;
  color: readonly [number, number, number];
  /** Density of the newest point (older points fade linearly to zero). */
  intensity: number;
}

/** Edge half-lengths the box can take (M): it only changes when the content outgrows it, so voxels do not shimmer. */
export const VOLUME_HALF_STEPS = [8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 80] as const;

/** Smallest box half-size that holds `extent` (the largest distance from the hole of anything to draw), with a margin. */
export function chooseHalf(extent: number, current: number): number {
  const need = extent * 1.15 + 1;
  let pick: number = VOLUME_HALF_STEPS[VOLUME_HALF_STEPS.length - 1]!;
  for (const h of VOLUME_HALF_STEPS) {
    if (h >= need) {
      pick = h;
      break;
    }
  }
  // shrink only when the content uses less than 40 % of the current box
  if (pick < current && need > current * 0.4) return current;
  return pick;
}

export class ExperimentVolume {
  readonly size = VOLUME_SIZE;
  readonly data = new Uint8Array(VOLUME_SIZE * VOLUME_SIZE * VOLUME_SIZE * 4);
  readonly texture: Data3DTexture;
  /** Half-edge of the box, M. */
  half: number = VOLUME_HALF_STEPS[1];

  constructor() {
    this.texture = new Data3DTexture(this.data, VOLUME_SIZE, VOLUME_SIZE, VOLUME_SIZE);
    this.texture.format = RGBAFormat;
    this.texture.type = UnsignedByteType;
    this.texture.minFilter = LinearFilter;
    this.texture.magFilter = LinearFilter;
    this.texture.wrapS = this.texture.wrapT = this.texture.wrapR = ClampToEdgeWrapping;
    this.texture.generateMipmaps = false;
    this.texture.unpackAlignment = 1;
    this.texture.needsUpdate = true;
  }

  /** Voxel edge, M. */
  get voxel(): number {
    return (2 * this.half) / this.size;
  }

  /** Index of the voxel containing coordinate x along an axis (may be outside 0 … size − 1). */
  private cell(x: number): number {
    return Math.floor((x + this.half) / this.voxel);
  }

  /** Add a Gaussian blob of standard deviation `sigma` (M) and peak density `density` with the given colour. */
  private splat(x: number, y: number, z: number, sigma: number, density: number, color: readonly [number, number, number]): void {
    const n = this.size;
    const v = this.voxel;
    const reach = 2.6 * sigma;
    const i0 = Math.max(0, this.cell(x - reach));
    const i1 = Math.min(n - 1, this.cell(x + reach));
    const j0 = Math.max(0, this.cell(y - reach));
    const j1 = Math.min(n - 1, this.cell(y + reach));
    const k0 = Math.max(0, this.cell(z - reach));
    const k1 = Math.min(n - 1, this.cell(z + reach));
    if (i0 > i1 || j0 > j1 || k0 > k1) return;
    const inv = 1 / (2 * sigma * sigma);
    for (let k = k0; k <= k1; k++) {
      const dz = -this.half + (k + 0.5) * v - z;
      for (let j = j0; j <= j1; j++) {
        const dy = -this.half + (j + 0.5) * v - y;
        let o = ((k * n + j) * n + i0) * 4;
        for (let i = i0; i <= i1; i++, o += 4) {
          const dx = -this.half + (i + 0.5) * v - x;
          const d = density * Math.exp(-(dx * dx + dy * dy + dz * dz) * inv);
          if (d < 0.004) continue;
          // saturating add straight into the 8-bit texture (no float accumulation buffer to clear and convert every frame)
          const out = this.data;
          out[o] = Math.min(255, out[o]! + color[0] * d * 255 + 0.5);
          out[o + 1] = Math.min(255, out[o + 1]! + color[1] * d * 255 + 0.5);
          out[o + 2] = Math.min(255, out[o + 2]! + color[2] * d * 255 + 0.5);
          out[o + 3] = Math.min(255, out[o + 3]! + d * 255 + 0.5);
        }
      }
    }
  }

  /**
   * Repaint the whole volume. `half` is the box half-size to use (see chooseHalf); anything outside the box is dropped.
   * Markers are never drawn smaller than 1.1 voxels (their blob would fall between voxel centres and flicker).
   */
  rasterise(markers: readonly VolumeMarker[], trails: readonly VolumeTrail[], half: number = this.half): void {
    this.half = half;
    this.data.fill(0);
    const v = this.voxel;
    for (const t of trails) {
      const pts = t.points;
      const span = Math.max(t.count - 1, 1);
      for (let i = 0; i < t.count; i++) {
        const x0 = pts[3 * i]!;
        const y0 = pts[3 * i + 1]!;
        const z0 = pts[3 * i + 2]!;
        // a string of beads closer than 0.4 voxel apart is a continuous line: fill the gap to the next stored point (fast bodies
        // leave points several voxels apart)
        let pieces = 1;
        let dx = 0;
        let dy = 0;
        let dz = 0;
        if (i + 1 < t.count) {
          dx = pts[3 * i + 3]! - x0;
          dy = pts[3 * i + 4]! - y0;
          dz = pts[3 * i + 5]! - z0;
          pieces = Math.min(64, Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / (0.4 * v))));
        }
        for (let p = 0; p < pieces; p++) {
          const f = p / pieces;
          const age = t.count > 1 ? (i + f) / span : 1; // 0 oldest … 1 newest
          const density = t.intensity * age * age * (p === 0 ? 1 : 0.7);
          if (density < 0.01) continue;
          this.splat(x0 + dx * f, y0 + dy * f, z0 + dz * f, 0.45 * v, density, t.color);
        }
      }
    }
    for (const m of markers) this.splat(m.x, m.y, m.z, Math.max(m.radius, 1.1 * v) * 0.5, m.intensity * 1.6, m.color);
    this.texture.needsUpdate = true;
  }

  /** Whether any voxel is non-empty (tests). */
  get isEmpty(): boolean {
    for (let o = 3; o < this.data.length; o += 4) if (this.data[o] !== 0) return false;
    return true;
  }

  /** The voxel centre containing a point, and its stored RGBA (tests). */
  voxelAt(x: number, y: number, z: number): [number, number, number, number] | null {
    const n = this.size;
    const i = this.cell(x);
    const j = this.cell(y);
    const k = this.cell(z);
    if (i < 0 || j < 0 || k < 0 || i >= n || j >= n || k >= n) return null;
    const o = ((k * n + j) * n + i) * 4;
    return [this.data[o]!, this.data[o + 1]!, this.data[o + 2]!, this.data[o + 3]!];
  }

  dispose(): void {
    this.texture.dispose();
  }
}
