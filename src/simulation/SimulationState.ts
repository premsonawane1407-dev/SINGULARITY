import type { OrbitState } from '../camera/orbitMath';
import { DEFAULT_ORBIT } from '../camera/CameraPresets';
import { DEFAULT_COLOR_SCHEME, type ColorSchemeId } from '../rendering/colorSchemes';

// ── Disk model and image order (Milestone 05) ─────────────────────────────────────────────────

export type DiskProfileId = 'novikov-thorne' | 'newtonian';

export interface DiskProfileInfo {
  label: string;
  /** Shader mode: 0 = flux table (Novikov–Thorne), 1 = Newtonian-limit formula. */
  mode: number;
  /** Short code used in share links. */
  code: string;
  about: string;
}

export const DISK_PROFILES: Readonly<Record<DiskProfileId, DiskProfileInfo>> = {
  'novikov-thorne': {
    label: 'Relativistic',
    mode: 0,
    code: 'nt',
    about: 'Novikov–Thorne / Page–Thorne flux for a Schwarzschild hole: zero torque at the ISCO, so the edge is dim and the brightest ring lies near 9.5 M.',
  },
  newtonian: {
    label: 'Newtonian limit',
    mode: 1,
    code: 'nw',
    about: 'The simpler Shakura–Sunyaev form used until Milestone 04: T⁴ ∝ r⁻³(1 − √(6/r)). Brightest at 8.2 M and sharper at the inner edge.',
  },
};
export const DISK_PROFILE_ORDER: readonly DiskProfileId[] = ['novikov-thorne', 'newtonian'];
export const DEFAULT_DISK_PROFILE: DiskProfileId = 'novikov-thorne';

export function isDiskProfileId(value: unknown): value is DiskProfileId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(DISK_PROFILES, value);
}

/**
 * Which images of the disk to draw. Light that crosses the disk plane more than once forms the higher-order
 * images: n = 0 is the direct image, n = 1 the secondary one (the lower arc), n ≥ 2 the photon-ring images.
 * Hidden crossings are skipped, not blocked, so the images behind them show.
 */
export type ImageOrderId = 'all' | 'direct' | 'secondary' | 'ring';

export interface ImageOrderInfo {
  label: string;
  /** Shader selector. */
  mode: number;
  code: string;
  about: string;
}

export const IMAGE_ORDERS: Readonly<Record<ImageOrderId, ImageOrderInfo>> = {
  all: { label: 'All', mode: 0, code: 'a', about: 'Everything the rays meet: the direct image, the lower arc and the photon ring.' },
  direct: { label: 'Direct', mode: 1, code: 'd', about: 'n = 0: light that crosses the disk plane once on its way to you (the disk as it would look without strong lensing, only more bent).' },
  secondary: { label: 'Secondary', mode: 2, code: 's', about: 'n = 1: light that crossed the plane once, went around the hole, and met the disk on its second crossing — the lower arc and the far side seen from underneath.' },
  ring: { label: 'Ring', mode: 3, code: 'r', about: 'n ≥ 2: light that circled the photon sphere at least once more. Each image is about e^π ≈ 23 times thinner than the one before; together they make the photon ring.' },
};
export const IMAGE_ORDER_ORDER: readonly ImageOrderId[] = ['all', 'direct', 'secondary', 'ring'];

export function isImageOrderId(value: unknown): value is ImageOrderId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(IMAGE_ORDERS, value);
}

// ── Quality ─────────────────────────────────────────────────────────────────────────────────────

export type QualityPreset = 'low' | 'medium' | 'high' | 'ultra';

/**
 * Per-preset rendering budget: pixel count and the ray-integration step budget. A larger budget
 * resolves rays that wind closer to the photon sphere (thinner photon-ring images) at more GPU cost;
 * rays that exhaust the budget are drawn black (decision D-14 / P-08). Physics results do not change.
 */
export interface QualityBudget {
  label: string;
  /** Upper bound on devicePixelRatio. */
  maxPixelRatio: number;
  /** Extra multiplier on resolution (<1 renders fewer pixels and lets the browser upscale). */
  renderScale: number;
  /** Integration steps per ray (RK4, ≤ 0.05 rad each). */
  maxSteps: number;
  note: string;
}

export const QUALITY_ORDER: readonly QualityPreset[] = ['low', 'medium', 'high', 'ultra'];

export const QUALITY_BUDGETS: Record<QualityPreset, QualityBudget> = {
  low: { label: 'Low', maxPixelRatio: 1, renderScale: 0.6, maxSteps: 160, note: '60 % resolution, 160 ray steps — for weak GPUs and phones' },
  medium: { label: 'Medium', maxPixelRatio: 1.25, renderScale: 0.85, maxSteps: 224, note: '85 % resolution, 224 ray steps' },
  high: { label: 'High', maxPixelRatio: 1.5, renderScale: 1, maxSteps: 320, note: 'Native resolution, 320 ray steps' },
  ultra: { label: 'Ultra', maxPixelRatio: 2, renderScale: 1, maxSteps: 448, note: 'Native resolution, 448 ray steps' },
};

// ── Mass ────────────────────────────────────────────────────────────────────────────────────────

export const MASS_MIN_SOLAR = 3;
export const MASS_MAX_SOLAR = 6.6e10;

export interface MassPreset {
  id: string;
  label: string;
  massSolar: number;
  note: string;
}

/** Approximate literature masses; chips in the UI. */
export const MASS_PRESETS: readonly MassPreset[] = [
  { id: 'stellar', label: 'Stellar', massSolar: 10, note: 'A typical stellar-mass black hole' },
  { id: 'cygx1', label: 'Cyg X-1', massSolar: 21.2, note: 'Cygnus X-1 (≈ 21 M☉)' },
  { id: 'sgra', label: 'Sgr A*', massSolar: 4.3e6, note: 'Milky Way centre (≈ 4.3 × 10⁶ M☉)' },
  { id: 'm87', label: 'M87*', massSolar: 6.5e9, note: 'M87 galaxy (≈ 6.5 × 10⁹ M☉)' },
];

// ── Parameters ──────────────────────────────────────────────────────────────────────────────────

export interface SimulationParams {
  /** Black-hole mass in solar masses. */
  massSolar: number;
  quality: QualityPreset;
  starfield: boolean;
  /** Linear exposure multiplier applied before tone mapping. */
  exposure: number;
  /** true = integrate Schwarzschild geodesics (lensing); false = straight rays through flat space. */
  lensing: boolean;
  /** Draw the accretion disk. */
  disk: boolean;
  /** Disk brightness multiplier. */
  diskBrightness: number;
  /** Disk colour-temperature scale (1 = the model's nominal temperature). */
  diskTemperature: number;
  /** Exponent on the frequency-shift factor g: 1 = physical Doppler/gravitational shift, 0 = none. */
  doppler: number;
  /** Bloom strength (camera glow, not physics). */
  glow: number;
  /** Outer radius of the disk, M (a model choice; the inner edge is the ISCO). */
  diskOuterRadius: number;
  /** Overlay: amber radius rings on the disk plane (every 5 M, plus the ISCO edge). */
  overlayRings: boolean;
  /** Overlay: the analytic critical curve (shadow edge, b = 3√3 M). */
  overlayCritical: boolean;
  /** Radial brightness/temperature profile of the disk. */
  diskProfile: DiskProfileId;
  /** Strength of the procedural plasma turbulence: 0 = smooth profile, 1 = default, up to 1.5. */
  turbulence: number;
  /** Which images of the disk are drawn (all, or one order of the higher-order images). */
  imageOrder: ImageOrderId;
  /** Orbiting hot spots: a few warm patches that make the rotation visible (a visual model, see physics/disk/hotSpots). */
  hotSpots: boolean;
  /** Visual rotation speed, × the default (0 = frozen). Not physical time: see DISK_VISUAL_SPIN. */
  rotationSpeed: number;
  /** How the disk is coloured (artistic, physical blackbody, false-colour maps, redshift map). */
  colorScheme: ColorSchemeId;
  /** Slow camera drift; driven by simulation time, so pause and time multiplier affect it. */
  autoOrbit: boolean;
  paused: boolean;
  /** Simulation time multiplier. */
  timeScale: number;
  /** Camera flights jump instead of animating; set from prefers-reduced-motion. */
  reducedMotion: boolean;
}

/** Default Doppler exponent: damped so the receding side stays readable (1 = physical). Labelled artistic in the UI. */
export const DOPPLER_DEFAULT = 0.3;
export const GLOW_DEFAULT = 0.35;

/** Disk annulus in M: inner edge at the ISCO (r = 6); the outer edge is a model choice. */
export const DISK_OUTER_RADIUS = 30;
/** Visual rotation speed at "1×": the ISCO orbit takes ≈ 20 s of simulation time (the physical period at 4.3 × 10⁶ M☉ is ≈ 33 min). */
export const DISK_VISUAL_SPIN = 4.6;

/** Allowed ranges of the numeric parameters — one source for the store, the sliders and shared-link parsing. */
export const PARAM_LIMITS = {
  massSolar: [MASS_MIN_SOLAR, MASS_MAX_SOLAR],
  exposure: [0.1, 4],
  diskBrightness: [0.1, 4],
  diskTemperature: [0.5, 1.8],
  doppler: [0, 1],
  glow: [0, 2],
  diskOuterRadius: [10, 40],
  rotationSpeed: [0, 4],
  turbulence: [0, 1.5],
} as const satisfies Record<string, readonly [number, number]>;

export const TIME_SCALES: readonly number[] = [0.25, 0.5, 1, 2, 4];

/** Vertical field of view of the observatory camera. */
export const FOV_Y_DEGREES = 45;

/** Camera drift rate: ≈ 105 s per revolution at 1× (simulation seconds, not real seconds). */
export const AUTO_ORBIT_RAD_PER_SIM_SECOND = 0.06;

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

function prefersCoarsePointer(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;
}

export function createDefaultParams(): SimulationParams {
  const reducedMotion = prefersReducedMotion();
  return {
    massSolar: 4.3e6,
    quality: prefersCoarsePointer() ? 'low' : 'medium',
    starfield: true,
    exposure: 1,
    lensing: true,
    disk: true,
    diskBrightness: 1,
    diskTemperature: 1,
    doppler: DOPPLER_DEFAULT,
    glow: GLOW_DEFAULT,
    diskOuterRadius: DISK_OUTER_RADIUS,
    overlayRings: false,
    overlayCritical: false,
    hotSpots: true,
    rotationSpeed: 1,
    diskProfile: DEFAULT_DISK_PROFILE,
    turbulence: 1,
    imageOrder: 'all',
    colorScheme: DEFAULT_COLOR_SCHEME,
    autoOrbit: !reducedMotion,
    paused: false,
    timeScale: 1,
    reducedMotion,
  };
}

// ── Telemetry (written by the controller ~4×/s, read by the UI) ─────────────────────────────────

export interface Telemetry {
  /** Rendered frames per second; 0 while idle. */
  fps: number;
  /** Mean milliseconds between rendered frames. */
  frameMs: number;
  /** True when nothing changed and the renderer deliberately skipped drawing (saves power). */
  idle: boolean;
  width: number;
  height: number;
  pixelRatio: number;
  gpu: string;
  software: boolean;
  /** Simulation clock, seconds (scaled by time multiplier, frozen while paused). */
  simTime: number;
  camera: OrbitState;
}

export const INITIAL_TELEMETRY: Telemetry = {
  fps: 0,
  frameMs: 0,
  idle: false,
  width: 0,
  height: 0,
  pixelRatio: 1,
  gpu: '—',
  software: false,
  simTime: 0,
  camera: { ...DEFAULT_ORBIT },
};

export type SimulationStatus = 'initializing' | 'running' | 'context-lost' | 'unsupported' | 'error';

// ── Physics modes ───────────────────────────────────────────────────────────────────────────────

export type PhysicsModeId = 'flat-foundation' | 'schwarzschild-geodesic' | 'kerr-geodesic';

/** none = nothing checked; partial = the geodesic maths is checked against analytic limits but parts of the picture are models; full = every part. */
export type ValidationLevel = 'none' | 'partial' | 'full';

export interface PhysicsModeInfo {
  id: PhysicsModeId;
  /** Short badge text shown permanently in the UI. */
  badge: string;
  title: string;
  /** Milestone in which the mode becomes available. */
  milestone: number;
  available: boolean;
  validation: ValidationLevel;
  summary: string;
  computed: readonly string[];
  notComputed: readonly string[];
}

export const VALIDATION_LABEL: Record<ValidationLevel, string> = {
  none: 'not validated',
  partial: 'partly validated',
  full: 'validated',
};

/** Every physics mode must be clearly identified (decision D-08, criterion C-10). */
export const PHYSICS_MODES: Record<PhysicsModeId, PhysicsModeInfo> = {
  'flat-foundation': {
    id: 'flat-foundation',
    badge: 'FLAT · NO LENSING',
    title: 'Flat space (lensing switched off)',
    milestone: 1,
    available: true,
    validation: 'none',
    summary:
      'Straight rays through undistorted space. The dark disc is the exact analytic Schwarzschild shadow; the disk is drawn as if it were a flat ring. This is the comparison picture that shows what curved spacetime adds.',
    computed: [
      'Event-horizon, photon-sphere, ISCO radii and the analytic shadow angle (closed form, unit-tested)',
      'Per-pixel camera rays and the intersection of each ray with the disk plane',
    ],
    notComputed: [
      'Gravitational lensing — background stars and the disk are NOT bent',
      'No photon ring and no secondary image of the disk',
      'Frequency shift is 1 everywhere (no Doppler or gravitational redshift)',
    ],
  },
  'schwarzschild-geodesic': {
    id: 'schwarzschild-geodesic',
    badge: 'SCHWARZSCHILD · GEODESIC',
    title: 'Schwarzschild light rays + thin disk',
    milestone: 3,
    available: true,
    validation: 'partial',
    summary:
      'Every pixel follows a light ray backwards through Schwarzschild spacetime (RK4 integration of the photon-orbit equation). Rays that reach the horizon are black; the rest show the sky they really come from, so the far side of the disk is bent over the shadow and the photon ring appears by itself.',
    computed: [
      'Null geodesics, integrated per pixel and checked against an independent CPU quadrature',
      'Capture, the shadow edge and the critical impact parameter 3√3 M',
      'Lensed sky: stars and the galactic band at their deflected positions',
      'Higher-order disk images (the arc under the shadow, the photon ring) up to the step budget',
      'Relativistic (Novikov–Thorne) thin-disk profile and the exact frequency shift g of circular orbits',
      'Blackbody colour: Planck spectrum → CIE 1931 → sRGB at the observed temperature T ∝ g·T_local (checked against the Planckian locus)',
    ],
    notComputed: [
      'Disk colours and streaks are artistic in the default Emerald scheme. Blackbody is the colour of a Planck spectrum at the observed temperature (visualisation temperature scale); Thermal and Radio are false-colour maps; Redshift maps g. Brightness follows (g·T)⁴ but is not a calibrated spectrum. Turbulence and hot spots are procedural',
      'Doppler beaming is damped by default (exponent 0.3); set 1 for the physical value',
      'Glow is a camera effect, not radiative transfer',
      'Stars are lensed in position only (no magnification or stretching)',
      'No disk thickness, corona, scattered light or light-travel delay; non-rotating hole',
    ],
  },
  'kerr-geodesic': {
    id: 'kerr-geodesic',
    badge: 'KERR · GEODESIC',
    title: 'Kerr null geodesics (Milestone 06)',
    milestone: 6,
    available: false,
    validation: 'none',
    summary: 'Rotating black hole with frame dragging. Only labelled Kerr once validated against published results.',
    computed: [],
    notComputed: [],
  },
};

export function physicsModeFor(lensing: boolean): PhysicsModeId {
  return lensing ? 'schwarzschild-geodesic' : 'flat-foundation';
}

export const ACTIVE_PHYSICS_MODE: PhysicsModeId = physicsModeFor(true);
