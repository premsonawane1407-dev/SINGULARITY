import { Data3DTexture, GLSL3, RGBAFormat, ShaderMaterial, UnsignedByteType, Vector2, Vector3, Vector4, type IUniform } from 'three';
import { registerShaderChunks, shaders } from '../shaders';
import { BLACKBODY_PEAK_KELVIN, RAMP_STOPS } from '../colorSchemes';

/**
 * Numbers the GLSL integrator shares with its CPU reference. They come from the physics layer
 * (KERR_RAY_SETTINGS, kerrDisk) via the caller, so there is exactly one source of truth and the
 * rendering layer has no physics imports.
 */
export interface ShaderConstants {
  /** Largest swept angle per step, radians (and largest azimuth change per step). */
  angleStep: number;
  /** A step may change r − r₊ by at most this fraction. */
  radialFraction: number;
  poleApproach: number;
  azimuthStep: number;
  /** Outward rays beyond r = 1/uExit are taken as escaped. */
  uExit: number;
  /** Rays that come within r₊ + this are captured. */
  horizonMargin: number;
  radialFloor: number;
  /** Floors that keep divisions finite. */
  floorOneMinusMu2: number;
  floorLambda: number;
  floorSpeed: number;
  /** Rays that sweep more than this angle on the sky sphere are sampled five times. */
  windingSupersample: number;
  /** Entries of the shadow-edge table (a multiple of 4). */
  shadowTableSize: number;
  /** Peak of the unnormalised thin-disk temperature profile. */
  diskPeak: number;
  /** Orbiting hot spots as [radius, azimuth at t = 0, arc σ, radial σ] (M, radians). */
  hotSpots: ReadonlyArray<readonly [number, number, number, number]>;
  /** Entries of the ln q table of the relativistic disk flux (physics/disk/kerrDisk.ts); the values arrive per frame. */
  fluxTableSize: number;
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
  uSpin: IUniform<number>;
  uShadowTab: IUniform<Vector4[]>;
  uStarfield: IUniform<number>;
  uSkyWarm: IUniform<number>;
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
  /** Experiment volume (markers and trails), its on-switch, box half-size, voxel edge and brightness. */
  uVolume: IUniform<Data3DTexture>;
  uVolOn: IUniform<number>;
  uVolHalf: IUniform<number>;
  uVolVoxel: IUniform<number>;
  uVolGain: IUniform<number>;
  uPilot: IUniform<number>;
  uBeta: IUniform<Vector3>;
  uLookRight: IUniform<Vector3>;
  uLookUp: IUniform<Vector3>;
  uLookForward: IUniform<Vector3>;
}

/** A 1×1×1 empty volume: what the sampler is bound to until an experiment brings its own. */
function emptyVolume(): Data3DTexture {
  const t = new Data3DTexture(new Uint8Array(4), 1, 1, 1);
  t.format = RGBAFormat;
  t.type = UnsignedByteType;
  t.needsUpdate = true;
  return t;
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
        ANGLE_STEP: glslFloat(constants.angleStep),
        RADIAL_FRACTION: glslFloat(constants.radialFraction),
        POLE_APPROACH: glslFloat(constants.poleApproach),
        AZIMUTH_STEP: glslFloat(constants.azimuthStep),
        U_EXIT: glslFloat(constants.uExit),
        HORIZON_MARGIN: glslFloat(constants.horizonMargin),
        RADIAL_FLOOR: glslFloat(constants.radialFloor),
        FLOOR_MU: glslFloat(constants.floorOneMinusMu2),
        FLOOR_LAMBDA: glslFloat(constants.floorLambda),
        FLOOR_SPEED: glslFloat(constants.floorSpeed),
        WINDING_SUPERSAMPLE: glslFloat(constants.windingSupersample),
        SHADOW_N: String(constants.shadowTableSize),
        DISK_PEAK: glslFloat(constants.diskPeak),
        MAX_STEPS: String(Math.round(constants.maxSteps)),
        HOT_SPOT_COUNT: String(Math.max(1, constants.hotSpots.length)),
        FLUX_N: String(constants.fluxTableSize),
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
        uSpin: { value: 0 },
        uShadowTab: { value: Array.from({ length: constants.shadowTableSize / 4 }, () => new Vector4(0.1, 0.1, 0.1, 0.1)) },
        uStarfield: { value: 1 },
        uSkyWarm: { value: 0 },
        uDebugMode: { value: 0 },
        uLensing: { value: 1 },
        uDisk: { value: 1 },
        uMaxSteps: { value: 256 },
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
        uFluxTab: { value: Array.from({ length: Math.ceil(constants.fluxTableSize / 4) }, () => new Vector4()) },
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
        uVolume: { value: emptyVolume() },
        uVolOn: { value: 0 },
        uVolHalf: { value: 12 },
        uVolVoxel: { value: 0.25 },
        uVolGain: { value: 2 },
        uPilot: { value: 0 },
        uBeta: { value: new Vector3(0, 0, 0) },
        uLookRight: { value: new Vector3(1, 0, 0) },
        uLookUp: { value: new Vector3(0, 1, 0) },
        uLookForward: { value: new Vector3(0, 0, -1) },
      } satisfies BlackHoleUniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped: false, // output is linear HDR; tone mapping happens once, in the OutputPass
    });
  }
}
