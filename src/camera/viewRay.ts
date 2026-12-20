import { viewDirectionInZamoFrame } from '../physics/flight/observer';
import { orbitBasis, type OrbitState, type Vec3 } from './orbitMath';

export interface PilotView {
  beta: Vec3;
  look: { right: Vec3; up: Vec3; forward: Vec3 };
}

export interface ViewRayInputs {
  /** Drawing-buffer size, pixels. */
  width: number;
  height: number;
  /** tan(fovY / 2). */
  tanHalfFov: number;
  camera: Readonly<OrbitState>;
  /** First-person view: the direction is then the one the pilot looks along (the pilot's frame), see `zamoRayDirection`. */
  pilot?: PilotView | null;
}

/**
 * Unit view direction (world space) through the centre of pixel (px, py), origin top-left.
 *
 * This is the CPU twin of the first lines of blackhole.frag.glsl: the browser tests use it to build
 * the exact ray the GPU traced for a pixel and compare the two. Keep them in sync.
 */
export function viewRayDirection(px: number, py: number, inputs: ViewRayInputs): Vec3 {
  const { width, height, tanHalfFov, camera, pilot } = inputs;
  const { right, up, forward } = pilot ? pilot.look : orbitBasis(camera);
  const ndcX = ((px + 0.5) / width) * 2 - 1;
  const ndcY = 1 - ((py + 0.5) / height) * 2;
  const x = (ndcX - (pilot ? 0 : camera.shiftX)) * (width / height) * tanHalfFov;
  const y = (ndcY - (pilot ? 0 : camera.shiftY)) * tanHalfFov;
  const d = {
    x: forward.x + x * right.x + y * up.x,
    y: forward.y + x * right.y + y * up.y,
    z: forward.z + x * right.z + y * up.z,
  };
  const n = Math.hypot(d.x, d.y, d.z);
  return { x: d.x / n, y: d.y / n, z: d.z / n };
}

/**
 * The direction in which the *ZAMO* at the camera sees what pixel (px, py) shows: the pilot's view direction aberrated by the ship's
 * velocity. Without a pilot it is `viewRayDirection` itself. CPU twin of the first lines of `traceView` in the shader.
 */
export function zamoRayDirection(px: number, py: number, inputs: ViewRayInputs): Vec3 {
  const ship = viewRayDirection(px, py, inputs);
  return inputs.pilot ? viewDirectionInZamoFrame(ship, inputs.pilot.beta) : ship;
}
