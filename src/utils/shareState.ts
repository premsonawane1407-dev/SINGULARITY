import { DEFAULT_LIMITS } from '../camera/CameraPresets';
import { clamp, degToRad, radToDeg, wrapAngle, type OrbitState } from '../camera/orbitMath';
import { isColorSchemeId } from '../rendering/colorSchemes';
import {
  DISK_PROFILES,
  DISK_PROFILE_ORDER,
  IMAGE_ORDERS,
  IMAGE_ORDER_ORDER,
  PARAM_LIMITS,
  QUALITY_ORDER,
  type QualityPreset,
  type SimulationParams,
} from '../simulation/SimulationState';

/**
 * Shareable links: the camera and the visual parameters are written into the URL hash, e.g.
 *
 *   #v=1&d=14&p=82&a=40&m=4.3e6&q=medium&l=1&k=1&b=1&t=1&dp=0.3&g=0.35&e=1&s=1&o=30&rr=0&cc=0&cs=emerald
 *
 * The hash is **untrusted input** (anybody can send you a link), so decoding validates every field on
 * its own: numbers must be finite and are clamped to the same limits the sliders use, booleans must be
 * 0 or 1, enums must be known values, unknown keys and over-long input are ignored. A link can never
 * put the application in a state the controls could not reach.
 */

export const SHARE_VERSION = 1;
/** Longer hashes are not ours; they are ignored without parsing. */
export const MAX_SHARE_LENGTH = 600;

/** The parameters a link carries (time, pause and motion settings are personal and are not shared). */
export type SharedParams = Pick<
  SimulationParams,
  | 'massSolar'
  | 'quality'
  | 'starfield'
  | 'exposure'
  | 'lensing'
  | 'disk'
  | 'diskBrightness'
  | 'diskTemperature'
  | 'diskOuterRadius'
  | 'doppler'
  | 'glow'
  | 'overlayRings'
  | 'overlayCritical'
  | 'hotSpots'
  | 'rotationSpeed'
  | 'diskProfile'
  | 'turbulence'
  | 'spin'
  | 'imageOrder'
  | 'colorScheme'
>;

export interface SharedState {
  camera: OrbitState;
  params: SharedParams;
}

export interface DecodedShare {
  camera: Partial<OrbitState>;
  params: Partial<SharedParams>;
  /** Keys that were present but rejected (bad value) — reported to the user, never applied. */
  rejected: string[];
  /** False when the string is not a share link at all (no/unknown version). */
  recognised: boolean;
}

/** Significant-digit rounding that keeps links short without visibly changing a view. */
const num = (v: number, digits = 6): string => String(Number(v.toPrecision(digits)));
const flag = (b: boolean): string => (b ? '1' : '0');

export function encodeShareState(state: SharedState): string {
  const { camera: c, params: p } = state;
  const pairs: Array<[string, string]> = [
    ['v', String(SHARE_VERSION)],
    ['d', num(c.distance, 5)],
    ['p', num(radToDeg(c.polar), 5)],
    ['a', num(radToDeg(wrapAngle(c.azimuth)), 5)],
    ['sx', num(c.shiftX, 4)],
    ['sy', num(c.shiftY, 4)],
    ['m', num(p.massSolar, 4)],
    ['q', p.quality],
    ['l', flag(p.lensing)],
    ['k', flag(p.disk)],
    ['b', num(p.diskBrightness, 4)],
    ['t', num(p.diskTemperature, 4)],
    ['o', num(p.diskOuterRadius, 4)],
    ['dp', num(p.doppler, 4)],
    ['g', num(p.glow, 4)],
    ['e', num(p.exposure, 4)],
    ['s', flag(p.starfield)],
    ['rr', flag(p.overlayRings)],
    ['cc', flag(p.overlayCritical)],
    ['hs', flag(p.hotSpots)],
    ['rs', num(p.rotationSpeed, 4)],
    ['dm', DISK_PROFILES[p.diskProfile].code],
    ['tb', num(p.turbulence, 3)],
    ['sp', num(p.spin, 4)],
    ['io', IMAGE_ORDERS[p.imageOrder].code],
    ['cs', p.colorScheme],
  ];
  return pairs.map(([k, v]) => `${k}=${v}`).join('&');
}

/** Absolute link for the current view. `base` is origin + path without query or hash. */
export function buildShareUrl(base: string, state: SharedState): string {
  return `${base}#${encodeShareState(state)}`;
}

function parseNumber(raw: string | undefined): number | null {
  if (raw === undefined || raw === '' || raw.length > 24) return null;
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(raw)) return null; // no hex, no "Infinity", no "NaN"
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function parseFlag(raw: string | undefined): boolean | null {
  return raw === '1' ? true : raw === '0' ? false : null;
}

/** Decode a share string (with or without the leading `#`). Never throws. */
export function decodeShareState(input: string): DecodedShare {
  const empty: DecodedShare = { camera: {}, params: {}, rejected: [], recognised: false };
  const text = input.startsWith('#') ? input.slice(1) : input;
  if (text.length === 0 || text.length > MAX_SHARE_LENGTH) return empty;

  const map = new Map<string, string>();
  for (const part of text.split('&')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq);
    if (key.length > 3 || map.has(key)) continue; // our keys are ≤ 2 characters; first occurrence wins
    map.set(key, part.slice(eq + 1));
  }

  const version = parseNumber(map.get('v'));
  if (version === null || version < 1 || version > SHARE_VERSION) return empty;

  const out: DecodedShare = { camera: {}, params: {}, rejected: [], recognised: true };
  const reject = (key: string) => out.rejected.push(key);

  const number = (key: string, apply: (n: number) => void) => {
    if (!map.has(key)) return;
    const n = parseNumber(map.get(key));
    if (n === null) reject(key);
    else apply(n);
  };
  const boolean = (key: string, apply: (b: boolean) => void) => {
    if (!map.has(key)) return;
    const b = parseFlag(map.get(key));
    if (b === null) reject(key);
    else apply(b);
  };

  const L = DEFAULT_LIMITS;
  number('d', (n) => (out.camera.distance = clamp(n, L.minDistance, L.maxDistance)));
  number('p', (n) => (out.camera.polar = clamp(degToRad(n), L.minPolar, L.maxPolar)));
  number('a', (n) => (out.camera.azimuth = wrapAngle(degToRad(n))));
  number('sx', (n) => (out.camera.shiftX = clamp(n, -L.maxShift, L.maxShift)));
  number('sy', (n) => (out.camera.shiftY = clamp(n, -L.maxShift, L.maxShift)));

  number('m', (n) => (out.params.massSolar = clamp(n, ...PARAM_LIMITS.massSolar)));
  if (map.has('q')) {
    const q = map.get('q') as QualityPreset;
    if ((QUALITY_ORDER as readonly string[]).includes(q)) out.params.quality = q;
    else reject('q');
  }
  boolean('l', (b) => (out.params.lensing = b));
  boolean('k', (b) => (out.params.disk = b));
  number('b', (n) => (out.params.diskBrightness = clamp(n, ...PARAM_LIMITS.diskBrightness)));
  number('t', (n) => (out.params.diskTemperature = clamp(n, ...PARAM_LIMITS.diskTemperature)));
  number('o', (n) => (out.params.diskOuterRadius = clamp(n, ...PARAM_LIMITS.diskOuterRadius)));
  number('dp', (n) => (out.params.doppler = clamp(n, ...PARAM_LIMITS.doppler)));
  number('g', (n) => (out.params.glow = clamp(n, ...PARAM_LIMITS.glow)));
  number('e', (n) => (out.params.exposure = clamp(n, ...PARAM_LIMITS.exposure)));
  boolean('s', (b) => (out.params.starfield = b));
  boolean('rr', (b) => (out.params.overlayRings = b));
  boolean('cc', (b) => (out.params.overlayCritical = b));
  boolean('hs', (b) => (out.params.hotSpots = b));
  number('rs', (n) => (out.params.rotationSpeed = clamp(n, ...PARAM_LIMITS.rotationSpeed)));
  number('tb', (n) => (out.params.turbulence = clamp(n, ...PARAM_LIMITS.turbulence)));
  number('sp', (n) => (out.params.spin = clamp(n, ...PARAM_LIMITS.spin)));
  if (map.has('dm')) {
    const id = DISK_PROFILE_ORDER.find((k) => DISK_PROFILES[k].code === map.get('dm'));
    if (id) out.params.diskProfile = id;
    else reject('dm');
  }
  if (map.has('io')) {
    const id = IMAGE_ORDER_ORDER.find((k) => IMAGE_ORDERS[k].code === map.get('io'));
    if (id) out.params.imageOrder = id;
    else reject('io');
  }
  if (map.has('cs')) {
    const cs = map.get('cs');
    if (isColorSchemeId(cs)) out.params.colorScheme = cs;
    else reject('cs');
  }
  return out;
}
