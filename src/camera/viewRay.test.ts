import { describe, expect, it } from 'vitest';
import { DEFAULT_ORBIT } from './CameraPresets';
import { orbitBasis, orbitPosition } from './orbitMath';
import { viewRayDirection } from './viewRay';

const inputs = (over: Partial<typeof DEFAULT_ORBIT> = {}) => ({
  width: 800,
  height: 600,
  tanHalfFov: Math.tan(Math.PI / 8),
  camera: { ...DEFAULT_ORBIT, ...over },
});

describe('viewRayDirection', () => {
  it('returns unit vectors', () => {
    for (const [x, y] of [[0, 0], [799, 599], [400, 300], [13, 501]] as const) {
      const d = viewRayDirection(x, y, inputs());
      expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1, 12);
    }
  });

  it('the centre of the image looks at the black hole (no pan)', () => {
    const cam = { ...DEFAULT_ORBIT, shiftX: 0, shiftY: 0 };
    const pos = orbitPosition(cam);
    const len = Math.hypot(pos.x, pos.y, pos.z);
    // pixel centre of an even-sized image lies half a pixel off, so test with an odd size
    const d = viewRayDirection(400, 300, { width: 801, height: 601, tanHalfFov: Math.tan(Math.PI / 8), camera: cam });
    expect(d.x).toBeCloseTo(-pos.x / len, 12);
    expect(d.y).toBeCloseTo(-pos.y / len, 12);
    expect(d.z).toBeCloseTo(-pos.z / len, 12);
  });

  it('the top edge subtends half the vertical field of view', () => {
    const cam = { ...DEFAULT_ORBIT, shiftX: 0, shiftY: 0 };
    const { forward } = orbitBasis(cam);
    // centre of the topmost pixel row of a very tall image ≈ the top edge
    const d = viewRayDirection(500, 0, { width: 1001, height: 20001, tanHalfFov: Math.tan(Math.PI / 8), camera: cam });
    const angle = Math.acos(d.x * forward.x + d.y * forward.y + d.z * forward.z);
    expect(angle).toBeCloseTo(Math.PI / 8, 3);
  });

  it('screen-right is the camera basis right vector, screen-up is up', () => {
    const cam = { ...DEFAULT_ORBIT, shiftX: 0, shiftY: 0 };
    const { right, up } = orbitBasis(cam);
    const r = viewRayDirection(700, 300, inputs({ shiftX: 0, shiftY: 0 }));
    const u = viewRayDirection(400, 50, inputs({ shiftX: 0, shiftY: 0 }));
    expect(r.x * right.x + r.y * right.y + r.z * right.z).toBeGreaterThan(0.1);
    expect(u.x * up.x + u.y * up.y + u.z * up.z).toBeGreaterThan(0.1);
  });

  it('panning (shift) moves the black hole in the image: the ray through the shifted centre points at it', () => {
    const cam = { ...DEFAULT_ORBIT, shiftX: 0.2, shiftY: -0.1 };
    const pos = orbitPosition(cam);
    const len = Math.hypot(pos.x, pos.y, pos.z);
    const px = (0.2 + 1) / 2 * 801 - 0.5;
    const py = (1 - -0.1) / 2 * 601 - 0.5;
    const d = viewRayDirection(px, py, { width: 801, height: 601, tanHalfFov: Math.tan(Math.PI / 8), camera: cam });
    expect(d.x).toBeCloseTo(-pos.x / len, 9);
    expect(d.y).toBeCloseTo(-pos.y / len, 9);
    expect(d.z).toBeCloseTo(-pos.z / len, 9);
  });
});
