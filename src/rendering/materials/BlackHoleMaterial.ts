import { GLSL3, ShaderMaterial, Vector2, Vector3, Vector4, type IUniform } from 'three';
import { registerShaderChunks, shaders } from '../shaders';
import { BLACKBODY_PEAK_KELVIN, RAMP_STOPS } from '../colorSchemes';

/**
 * Numbers the GLSL integrator shares with its CPU reference. They come from the physics layer
 * (RAY_SETTINGS, thinDisk) via the caller, so there is exactly one source of truth and the
 * rendering layer has no physics imports.
 */
export interface ShaderConstants {
  /** Largest RK4 step in the swept angle φ, radians. */
  dphiMax: number;
  /** A step may change u = 1/r by at most this fraction. */
  stepFraction: number;
  /** Outward rays with u below this are extrapolated to infinity. */
  uExit: number;
  /** u at the event horizon (1/2). */
  uHorizon: number;
  /** Peak of the unnormalised thin-disk temperature profile. */
  diskPeak: number;
  /** Orbiting hot spots as [radius, azimuth at t = 0, arc σ, radial σ] (M, radians). */
  hotSpots: ReadonlyArray<readonly [number, number, number, number]>;
  /** ln q table of the relativistic disk flux (see physics/disk/novikovThorne.ts), 128 entries. */
  fluxTable: ArrayLike<number>;
  /** Radius the flux table ends at, M. */
  fluxTableRMax: number;
  /** Compile-time loop bound; the quality preset chooses the actual budget at run time. */
  maxSteps: number;
}

export interface BlackHoleUniforms {
  [name: string]: IUniform;
  uResolution: IUniform<Vector2>;
  uCamPos: IUniform<Vector3>;
  uRight: IUniform<Vector3>;
  uUp: IUniform<Vector3>;
  uForward: IUniform<Vector3>;
  uTanHalfFov: IUniform<number>;
  uShift: IUniform<Vector2>;
  uShadowAngle: IUniform<number>;
  uStarfield: IUniform<number>;
  uDebugMode: IUniform<number>;
  uLensing: IUniform<number>;
  uDisk: IUniform<number>;
  uMaxSteps: IUniform<number>;
  uDiskRadii: IUniform<Vector2>;
  uDiskTemp: IUniform<number>;
  uDiskBright: IUniform<number>;
  uDoppler: IUniform<number>;
  uDiskSpin: IUniform<number>;
  uSpotsOn: IUniform<number>;
  uProfile: IUniform<number>;
  uProfileGain: IUniform<number>;
  uTurbulence: IUniform<number>;
  uImageSel: IUniform<number>;
  uFluxTab: IUniform<Vector4[]>;
  uSpotBoost: IUniform<number>;
  uSpots: IUniform<Vector4[]>;
  uTime: IUniform<number>;
  uOverlayRings: IUniform<number>;
  uOverlayCritical: IUniform<number>;
  /** Disk colour scheme: 0 emerald (artistic) · 1 blackbody · 2 thermal · 3 radio · 4 redshift map. */
  uColorMode: IUniform<number>;
  /** 16 linear-sRGB stops of the selected scheme's ramp. */
  uRamp: IUniform<Vector3[]>;
  /** Ramp coordinate at the first and last stop. */
  uRampRange: IUniform<Vector2>;
  /** Blackbody scheme: observed temperature, kelvin, at relative temperature 1. */
  uPeakKelvin: IUniform<number>;
}

/** GLSL float literal for a JS number (an integer must keep its decimal point). */
export function glslFloat(n: number): string {
  if (!Number.isFinite(n)) throw new RangeError(`not a finite shader constant: ${n}`);
  return Number.isInteger(n) ? n.toFixed(1) : String(n);
}

/**
 * Full-screen ray-tracing material. All per-frame data is pushed through uniforms by
 * BlackHoleScene; the material itself knows nothing about the camera controller or the UI.
 */
export class BlackHoleMaterial extends ShaderMaterial {
  declare uniforms: BlackHoleUniforms;

  constructor(constants: ShaderConstants) {
    registerShaderChunks();
    super({
      glslVersion: GLSL3,
      vertexShader: shaders.blackholeVert,
      fragmentShader: shaders.blackholeFrag,
      defines: {
        DPHI_MAX: glslFloat(constants.dphiMax),
        STEP_FRACTION: glslFloat(constants.stepFraction),
        U_EXIT: glslFloat(constants.uExit),
        U_HORIZON: glslFloat(constants.uHorizon),
        DISK_PEAK: glslFloat(constants.diskPeak),
        MAX_STEPS: String(Math.round(constants.maxSteps)),
        HOT_SPOT_COUNT: String(Math.max(1, constants.hotSpots.length)),
        FLUX_N: String(constants.fluxTable.length),
        FLUX_RMAX: glslFloat(constants.fluxTableRMax),
      },
      uniforms: {
        uResolution: { value: new Vector2(1, 1) },
        uCamPos: { value: new Vector3(60, 0, 0) },
        uRight: { value: new Vector3(0, 0, -1) },
        uUp: { value: new Vector3(0, 1, 0) },
        uForward: { value: new Vector3(-1, 0, 0) },
        uTanHalfFov: { value: Math.tan(Math.PI / 8) },
        uShift: { value: new Vector2(0, 0) },
        uShadowAngle: { value: 0.1 },
        uStarfield: { value: 1 },
        uDebugMode: { value: 0 },
        uLensing: { value: 1 },
        uDisk: { value: 1 },
        uMaxSteps: { value: 224 },
        uDiskRadii: { value: new Vector2(6, 30) },
        uDiskTemp: { value: 1 },
        uDiskBright: { value: 1 },
        uDoppler: { value: 0.3 },
        uDiskSpin: { value: 4.6 },
        uSpotsOn: { value: 0 },
        uProfile: { value: 0 },
        uProfileGain: { value: 1 },
        uTurbulence: { value: 1 },
        uImageSel: { value: 0 },
        uFluxTab: {
          value: Array.from({ length: Math.ceil(constants.fluxTable.length / 4) }, (_, i) =>
            new Vector4(
              constants.fluxTable[4 * i] ?? 0,
              constants.fluxTable[4 * i + 1] ?? 0,
              constants.fluxTable[4 * i + 2] ?? 0,
              constants.fluxTable[4 * i + 3] ?? 0,
            ),
          ),
        },
        uSpotBoost: { value: 0 },
        uSpots: {
          value: Array.from({ length: Math.max(1, constants.hotSpots.length) }, (_, i) => {
            const s = constants.hotSpots[i] ?? [1, 0, 1, 1];
            return new Vector4(s[0], s[1], s[2], s[3]);
          }),
        },
        uTime: { value: 0 },
        uOverlayRings: { value: 0 },
        uOverlayCritical: { value: 0 },
        uColorMode: { value: 0 },
        uRamp: { value: Array.from({ length: RAMP_STOPS }, () => new Vector3()) },
        uRampRange: { value: new Vector2(0, 1) },
        uPeakKelvin: { value: BLACKBODY_PEAK_KELVIN },
      } satisfies BlackHoleUniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped: false, // output is linear HDR; tone mapping happens once, in the OutputPass
    });
  }
}
