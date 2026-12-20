import { orbitBasis, orbitPosition, type OrbitState } from '../camera/orbitMath';
import { iscoRadius } from '../physics/calculations/Kerr';
import { hotSpotsFor } from '../physics/disk/hotSpots';
import { kerrShadowTable, meanShadowRadius } from '../physics/calculations/KerrShadow';
import { shadowAngularRadius } from '../physics/calculations/PhotonSphere';
import { buildKerrFluxTable, kerrEqualLuminosityGain, KERR_FLUX_TABLE_R_MAX, KERR_FLUX_TABLE_SIZE } from '../physics/disk/kerrDisk';

/** Entries of the shadow-edge table the shader interpolates (a multiple of 4: it travels as vec4s). */
export const SHADOW_TABLE_SIZE = 64;
export { KERR_FLUX_TABLE_R_MAX, KERR_FLUX_TABLE_SIZE };

/** Outer radius of the default disk, M, at which the two disk profiles are matched in brightness (as in Milestone 05). */
const GAIN_REFERENCE_RADIUS = 30;

export interface SpinDiskData {
  spin: number;
  /** Inner edge of the disk = ISCO of this spin, M. */
  isco: number;
  /** ln q table of the Page–Thorne flux. */
  fluxTable: Float64Array;
  /** Brightness gain that matches the relativistic profile's exposure to the Newtonian-limit profile's. */
  gain: number;
  /** Hot spots for this inner edge as [radius, azimuth at t = 0, arc σ, radial σ] (they keep their distance from the ISCO). */
  hotSpots: ReadonlyArray<readonly [number, number, number, number]>;
}

export interface ShadowData {
  table: Float64Array;
  /** Mean angular radius, radians (the black sphere of the flat comparison mode). */
  mean: number;
}

/**
 * Per-frame physics that depends on the spin and the camera, computed in float64 on the CPU and cached:
 * the disk table changes only when the spin changes (≈ 1 ms), and the shadow edge only when the spin, the camera
 * distance or its polar angle change (the hole is axisymmetric, so the azimuth does not matter).
 */
export class KerrFrameData {
  private disk: SpinDiskData | null = null;
  private shadow: (ShadowData & { key: string }) | null = null;

  diskFor(spin: number): SpinDiskData {
    if (this.disk && this.disk.spin === spin) return this.disk;
    const table = buildKerrFluxTable(spin);
    this.disk = {
      spin,
      isco: iscoRadius(spin),
      fluxTable: table.lnQ,
      gain: kerrEqualLuminosityGain(spin, GAIN_REFERENCE_RADIUS, table),
      hotSpots: hotSpotsFor(iscoRadius(spin)).map((s) => [s.radius, s.azimuth0, s.arcSigma, s.radialSigma] as const),
    };
    return this.disk;
  }

  shadowFor(camera: Readonly<OrbitState>, spin: number): ShadowData {
    const key = `${camera.distance}|${camera.polar}|${spin}`;
    if (this.shadow && this.shadow.key === key) return this.shadow;
    let data: ShadowData;
    if (Math.abs(spin) < 1e-9) {
      const rho = shadowAngularRadius(camera.distance);
      data = { table: new Float64Array(SHADOW_TABLE_SIZE).fill(rho), mean: rho };
    } else {
      const view = { ...camera, azimuth: 0, shiftX: 0, shiftY: 0 };
      const basis = orbitBasis(view);
      const table = kerrShadowTable({ camPos: orbitPosition(view), right: basis.right, up: basis.up, forward: basis.forward }, spin, SHADOW_TABLE_SIZE);
      data = { table, mean: meanShadowRadius(table) };
    }
    this.shadow = { ...data, key };
    return this.shadow;
  }
}
