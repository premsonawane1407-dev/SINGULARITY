import { degToRad, type OrbitLimits, type OrbitState } from './orbitMath';

/**
 * Camera limits. The 3 M minimum is the photon sphere (decision P-03): inside it a *static*
 * observer needs extreme acceleration and the renderer has not been validated there. A free-fall
 * camera that plunges inside is planned for the cinematic milestone (M08).
 */
export const DEFAULT_LIMITS: OrbitLimits = {
  minDistance: 3,
  maxDistance: 600,
  minPolar: 0.005,
  maxPolar: Math.PI - 0.005,
  maxShift: 1,
};

function orbit(distance: number, polarDeg: number, azimuthDeg = 0, shiftX = 0, shiftY = 0): OrbitState {
  return { distance, polar: degToRad(polarDeg), azimuth: degToRad(azimuthDeg), shiftX, shiftY };
}

/** Initial / reset view: close to edge-on, like the primary visual reference. */
export const DEFAULT_ORBIT: OrbitState = orbit(60, 85, 0);

export type CameraPresetId = 'face-on' | 'edge-on' | 'side' | 'close-up' | 'wide' | 'cinematic';

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  /** Keyboard shortcut (the digit key). */
  hotkey: string;
  description: string;
  /** Waypoints; the camera flies from its current state through each in turn. */
  keyframes: OrbitState[];
  /** Seconds taken by each leg (same length as `keyframes`). */
  durations: number[];
}

export const CAMERA_PRESETS: readonly CameraPreset[] = [
  {
    id: 'face-on',
    label: 'Face-on',
    hotkey: '1',
    description: 'Look straight down the spin axis: the disk appears as concentric rings.',
    keyframes: [orbit(60, 1, 0)],
    durations: [1.8],
  },
  {
    id: 'edge-on',
    label: 'Edge-on',
    hotkey: '2',
    description: 'View along the disk plane (88° from the axis): lensing arches over and under the shadow.',
    keyframes: [orbit(60, 88, 0)],
    durations: [1.8],
  },
  {
    id: 'side',
    label: 'Side',
    hotkey: '3',
    description: 'A 70° inclination, between face-on and edge-on.',
    keyframes: [orbit(60, 70, 25)],
    durations: [1.8],
  },
  {
    id: 'close-up',
    label: 'Close-up',
    hotkey: '4',
    description: 'Fly in to 14 M, just outside the photon sphere region.',
    keyframes: [orbit(14, 82, 0)],
    durations: [2.4],
  },
  {
    id: 'wide',
    label: 'Wide',
    hotkey: '5',
    description: 'Pull back to see the whole system from 160 M.',
    keyframes: [orbit(160, 76, 15)],
    durations: [2.4],
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    hotkey: '6',
    description: 'A long, eased approach from far away to a low, close pass. (Scripted guided tour arrives in Milestone 08.)',
    keyframes: [orbit(280, 78, 50), orbit(16, 85, -8)],
    durations: [1.6, 10],
  },
];

export function getPreset(id: CameraPresetId): CameraPreset {
  const preset = CAMERA_PRESETS.find((p) => p.id === id);
  if (!preset) throw new Error(`Unknown camera preset: ${id}`);
  return preset;
}
