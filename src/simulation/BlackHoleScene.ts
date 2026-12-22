import { BufferAttribute, BufferGeometry, Mesh, OrthographicCamera, Scene, type Vector4 } from 'three';
import { orbitBasis, orbitPosition, type OrbitState, type Vec3 } from '../camera/orbitMath';
import { COLOR_SCHEMES, type ColorSchemeId } from '../rendering/colorSchemes';
import { ExperimentVolume, chooseHalf, type VolumeMarker, type VolumeTrail } from '../rendering/experimentVolume';
import { BlackHoleMaterial, type ShaderConstants } from '../rendering/materials/BlackHoleMaterial';

/** Debug read-back modes of the shader (0 = normal picture). */
export type DebugMode = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface DiskFrame {
  enabled: boolean;
  /** Inner and outer radius, M. */
  innerRadius: number;
  outerRadius: number;
  /** Colour-temperature scale (1 = the model's nominal temperature). */
  temperature: number;
  brightness: number;
  /** Exponent applied to the frequency-shift factor g (1 = physical, < 1 = damped for legibility). */
  doppler: number;
  /** Visual rotation speed multiplier (not physical time). */
  spin: number;
  /** Shader mode of the radial profile: 0 = relativistic flux table, 1 = Newtonian-limit formula. */
  profileMode: number;
  /** Brightness gain that keeps the two profiles at equal integrated brightness. */
  profileGain: number;
  /** Strength of the plasma turbulence (1 = default). */
  turbulence: number;
  /** Which image order to draw: 0 all, 1 direct (n = 0), 2 secondary (n = 1), 3 ring (n ≥ 2). */
  imageMode: number;
  /** Draw the orbiting hot spots. */
  hotSpots: boolean;
  /** Fractional temperature increase at a spot's centre. */
  hotSpotBoost: number;
  /** The spots as [radius, azimuth at t = 0, arc σ, radial σ] (M, radians); they depend on the ISCO. */
  hotSpotList: ReadonlyArray<readonly [number, number, number, number]>;
  colorScheme: ColorSchemeId;
}

/** What the experiments contribute to a frame: markers and trails to paint into the 3-D volume the rays sample. */
export interface ExperimentFrame {
  /** Changes whenever the content does; the volume is repainted only then. */
  key: string;
  markers: readonly VolumeMarker[];
  trails: readonly VolumeTrail[];
  /** Largest distance from the hole of anything drawn, M (chooses the size of the volume box). */
  extent: number;
  /** Marker brightness. */
  gain: number;
}

/**
 * First-person view (Milestone 08). The camera of the frame (`FrameInputs.camera`) then only carries the ship's position (its
 * distance, polar angle and azimuth, no shift) and serves the shadow table; the picture itself is drawn through the pilot's basis.
 */
export interface PilotFrame {
  /** The ship's velocity relative to the ZAMO at its position (c = 1), scene axes. */
  beta: Vec3;
  /** The pilot's view basis, scene axes (the pilot's axes are the ZAMO's boosted along β). */
  look: { right: Vec3; up: Vec3; forward: Vec3 };
}

/** Everything the scene needs to draw one frame. Plain data: no store, no DOM, no physics imports. */
export interface FrameInputs {
  camera: Readonly<OrbitState>;
  /** Vertical field of view, radians. */
  fovY: number;
  /** Flat mode: angular radius of the black disc; lensed mode: mean shadow radius for the camera distance, radians. */
  shadowAngle: number;
  /** Black-hole spin a/M. */
  spin: number;
  /** Angular radius of the shadow edge at uniformly spaced picture-plane angles ψ = −π … π (Bardeen), radians. */
  shadowTable: ArrayLike<number>;
  /** ln q table of the disk flux for the current spin (physics/disk/kerrDisk.ts). */
  fluxTable: ArrayLike<number>;
  starfield: boolean;
  /** Warm sky tints (menu backdrop only). */
  skyWarm?: boolean;
  /** true = integrate Kerr geodesics (Schwarzschild at spin 0); false = straight rays through flat space. */
  lensing: boolean;
  /** Integration step budget per ray. */
  maxSteps: number;
  disk: DiskFrame;
  overlays: { rings: boolean; critical: boolean };
  /** Simulation seconds (drives the disk rotation). */
  time: number;
  /** Bloom strength; 0 disables the pass. */
  glow: number;
  /** Diagnostics only: replace the sky by a flat grey so tests can measure the shadow edge. */
  debugFlatSky?: boolean;
  debugMode?: DebugMode;
  /** Test particles, photons and stars to draw (null / absent: nothing, and the shader skips the volume entirely). */
  experiment?: ExperimentFrame | null;
  /** First-person view of a moving ship (null / absent: the ZAMO at the orbit camera, as before). */
  pilot?: PilotFrame | null;
}

/** Copy a flat list of numbers into an array of vec4 uniforms. */
function pack(target: Vector4[], values: ArrayLike<number>): void {
  for (let i = 0; i < target.length; i++) {
    target[i]!.set(values[4 * i] ?? 0, values[4 * i + 1] ?? 0, values[4 * i + 2] ?? 0, values[4 * i + 3] ?? 0);
  }
}

/**
 * The scene graph: one full-screen triangle carrying the ray-tracing material, viewed through a
 * trivial orthographic camera. The "real" camera is the orbit state fed to the shader.
 */
export class BlackHoleScene {
  readonly scene = new Scene();
  /** Only used to satisfy the renderer; the geometry is already in clip space. */
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly material: BlackHoleMaterial;
  /** The markers and trails of the experiments, as the 3-D texture the shader samples. */
  readonly volume = new ExperimentVolume();
  private volumeKey: string | null = null;
  private readonly geometry = new BufferGeometry();
  private readonly mesh: Mesh;

  constructor(constants: ShaderConstants) {
    this.material = new BlackHoleMaterial(constants);
    this.material.uniforms.uVolume.value.dispose();
    this.material.uniforms.uVolume.value = this.volume.texture;
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  setResolution(width: number, height: number): void {
    this.material.uniforms.uResolution.value.set(width, height);
  }

  update(frame: FrameInputs): void {
    const u = this.material.uniforms;
    const pos = orbitPosition(frame.camera);
    const { right, up, forward } = orbitBasis(frame.camera);
    u.uCamPos.value.set(pos.x, pos.y, pos.z);
    u.uRight.value.set(right.x, right.y, right.z);
    u.uUp.value.set(up.x, up.y, up.z);
    u.uForward.value.set(forward.x, forward.y, forward.z);
    u.uTanHalfFov.value = Math.tan(frame.fovY / 2);
    u.uShift.value.set(frame.camera.shiftX, frame.camera.shiftY);
    u.uShadowAngle.value = frame.shadowAngle;
    u.uSpin.value = frame.spin;
    pack(u.uShadowTab.value, frame.shadowTable);
    pack(u.uFluxTab.value, frame.fluxTable);
    u.uStarfield.value = frame.starfield ? 1 : 0;
    u.uSkyWarm.value = frame.skyWarm ? 1 : 0;
    u.uDebugMode.value = frame.debugMode ?? (frame.debugFlatSky ? 1 : 0);
    u.uLensing.value = frame.lensing ? 1 : 0;
    u.uMaxSteps.value = frame.maxSteps;
    u.uDisk.value = frame.disk.enabled ? 1 : 0;
    u.uDiskRadii.value.set(frame.disk.innerRadius, frame.disk.outerRadius);
    u.uDiskTemp.value = frame.disk.temperature;
    u.uDiskBright.value = frame.disk.brightness;
    u.uDoppler.value = frame.disk.doppler;
    u.uDiskSpin.value = frame.disk.spin;
    u.uProfile.value = frame.disk.profileMode;
    u.uProfileGain.value = frame.disk.profileGain;
    u.uTurbulence.value = frame.disk.turbulence;
    u.uImageSel.value = frame.disk.imageMode;
    u.uSpotsOn.value = frame.disk.hotSpots ? 1 : 0;
    u.uSpotBoost.value = frame.disk.hotSpotBoost;
    frame.disk.hotSpotList.forEach((s, i) => u.uSpots.value[i]?.set(s[0], s[1], s[2], s[3]));
    u.uTime.value = frame.time;
    u.uOverlayRings.value = frame.overlays.rings ? 1 : 0;
    u.uOverlayCritical.value = frame.overlays.critical ? 1 : 0;
    this.updateExperiment(frame.experiment ?? null);
    const pilot = frame.pilot ?? null;
    u.uPilot.value = pilot ? 1 : 0;
    if (pilot) {
      u.uBeta.value.set(pilot.beta.x, pilot.beta.y, pilot.beta.z);
      u.uLookRight.value.set(pilot.look.right.x, pilot.look.right.y, pilot.look.right.z);
      u.uLookUp.value.set(pilot.look.up.x, pilot.look.up.y, pilot.look.up.z);
      u.uLookForward.value.set(pilot.look.forward.x, pilot.look.forward.y, pilot.look.forward.z);
    }
    if (frame.disk.colorScheme !== this.uploadedScheme) this.uploadScheme(frame.disk.colorScheme);
  }

  private updateExperiment(exp: ExperimentFrame | null): void {
    const u = this.material.uniforms;
    if (!exp) {
      u.uVolOn.value = 0;
      this.volumeKey = null;
      return;
    }
    if (exp.key !== this.volumeKey) {
      this.volume.rasterise(exp.markers, exp.trails, chooseHalf(exp.extent, this.volume.half));
      this.volumeKey = exp.key;
    }
    u.uVolOn.value = 1;
    u.uVolHalf.value = this.volume.half;
    u.uVolVoxel.value = this.volume.voxel;
    u.uVolGain.value = exp.gain;
  }

  /** The ramp is built in float64 on the CPU (blackbody integrates a spectrum), so it is uploaded only when the scheme changes. */
  private uploadedScheme: ColorSchemeId | null = null;

  private uploadScheme(id: ColorSchemeId): void {
    const scheme = COLOR_SCHEMES[id];
    const u = this.material.uniforms;
    scheme.stops().forEach(([r, g, b], i) => u.uRamp.value[i]?.set(r, g, b));
    u.uRampRange.value.set(scheme.range[0], scheme.range[1]);
    u.uColorMode.value = scheme.mode;
    this.uploadedScheme = id;
  }

  dispose(): void {
    this.volume.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
