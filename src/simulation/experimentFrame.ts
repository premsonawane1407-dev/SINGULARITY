import type { Experiment, ObjectKind } from '../physics/particles/experiment';
import { trailPositions } from '../physics/particles/experiment';
import type { VolumeMarker, VolumeTrail } from '../rendering/experimentVolume';
import type { ExperimentFrame } from './BlackHoleScene';

/** Marker and trail colours (linear RGB, brightest channel 1: the picture clips there). Photon: pale blue · probe: yellow · star and fragments: orange. */
export const EXPERIMENT_COLORS: Record<ObjectKind, readonly [number, number, number]> = {
  photon: [0.55, 0.85, 1.0],
  probe: [1.0, 0.85, 0.3],
  star: [1.0, 0.45, 0.12],
};

/** Coordinate time (M) over which a captured body's marker fades away. */
const CAPTURE_FADE = 8;

/** How far from the hole a photon is still drawn, M. */
export const PHOTON_REACH = 20;

/** Brightness of the markers in the picture. */
export const EXPERIMENT_GAIN = 0.9;

/** Every stored trail point is used (the rasteriser joins them into a continuous line). */
const TRAIL_STRIDE = 1;

/** Trails are a hint of the path, not a second object: much fainter than the marker. */
const TRAIL_INTENSITY = 0.08;

/**
 * The markers and trails to paint for the bodies of an experiment, as plain data for the scene. The marker of a star has the star's
 * real radius (it is drawn no smaller than the volume's display minimum); fragments of a disrupted star are small amber dots;
 * a captured body's marker fades out, its trail stays.
 */
export function buildExperimentFrame(ex: Experiment, selectedId: number | null): ExperimentFrame | null {
  if (ex.bodies.length === 0) return null;
  const markers: VolumeMarker[] = [];
  const trails: VolumeTrail[] = [];
  let extent = 0;
  const starR = ex.starRadiusM;
  for (const b of ex.bodies) {
    const colour = EXPERIMENT_COLORS[b.spec.kind];
    const boost = selectedId === b.id ? 1.25 : 1;
    // Light crosses the picture in a moment and leaves it: it must not enlarge the volume box (that would make every voxel,
    // and so every marker, coarser), so a photon is drawn only while it is within PHOTON_REACH of the hole.
    const reach = b.spec.kind === 'photon' ? PHOTON_REACH : Infinity;
    const fade = b.endedAt === null ? 1 : Math.max(0, 1 - (ex.time - b.endedAt) / CAPTURE_FADE);
    // trail
    const pts = trailPositions(b.trail);
    const kept: number[] = [];
    for (let i = pts.length - 1; i >= 0; i -= TRAIL_STRIDE) kept.push(i);
    kept.reverse();
    const data = new Float32Array(kept.length * 3);
    kept.forEach((idx, j) => {
      const p = pts[idx]!;
      data[3 * j] = p.x;
      data[3 * j + 1] = p.y;
      data[3 * j + 2] = p.z;
      extent = Math.max(extent, Math.min(Math.hypot(p.x, p.y, p.z), reach));
    });
    trails.push({ points: data, count: kept.length, color: colour, intensity: TRAIL_INTENSITY * boost });

    if (b.disruptedAt === null) {
      if (fade > 0) {
        const p = b.point.position;
        markers.push({
          x: p.x,
          y: p.y,
          z: p.z,
          radius: b.spec.kind === 'star' ? starR : 0,
          color: colour,
          intensity: fade * boost,
        });
        extent = Math.max(extent, Math.min(b.point.r, reach));
      }
    } else {
      for (const f of b.fragments) {
        const alive = f.engine.status === 'flying';
        if (!alive) continue;
        const p = f.point.position;
        markers.push({ x: p.x, y: p.y, z: p.z, radius: 0, color: EXPERIMENT_COLORS.star, intensity: 0.8 * boost });
        extent = Math.max(extent, Math.min(f.point.r, reach));
      }
    }
  }
  return { key: `${ex.version}:${ex.time.toFixed(5)}:${selectedId ?? 0}`, markers, trails, extent, gain: EXPERIMENT_GAIN };
}
