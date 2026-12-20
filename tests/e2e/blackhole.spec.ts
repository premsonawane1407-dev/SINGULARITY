import { expect, test, type Page } from '@playwright/test';
import { viewRayDirection } from '../../src/camera/viewRay';
import { iscoRadius } from '../../src/physics/calculations/Kerr';
import { KERR_RAY_SETTINGS, traceKerrRay } from '../../src/physics/geodesics/kerrRay';
import { orbitPosition } from '../../src/camera/orbitMath';
import { QUALITY_BUDGETS } from '../../src/simulation/SimulationState';
import { collectErrors, countLit, openObservatory, sampleRegion, setParams, settleCamera, stopAutoOrbit, telemetry } from './helpers';

/** Milestones 02–03: ray-traced Schwarzschild lensing, accretion disk, photon ring, glow. */

async function prepare(page: Page, params: Parameters<typeof setParams>[1] = {}) {
  await openObservatory(page);
  await stopAutoOrbit(page);
  await setParams(page, { glow: 0, ...params });
  await settleCamera(page);
}

/** Count lit pixels (R+G+B above threshold) inside a rectangle given as fractions of the frame. */
async function litInBox(page: Page, box: { x0: number; x1: number; y0: number; y1: number }, threshold = 24) {
  const { width, height } = await telemetry(page);
  const x = Math.floor(box.x0 * width);
  const y = Math.floor(box.y0 * height);
  const w = Math.floor((box.x1 - box.x0) * width);
  const h = Math.floor((box.y1 - box.y0) * height);
  const region = await sampleRegion(page, x, y, w, h);
  let lit = 0;
  let sum = 0;
  for (let i = 0; i < region.data.length; i += 4) {
    const v = (region.data[i] ?? 0) + (region.data[i + 1] ?? 0) + (region.data[i + 2] ?? 0);
    sum += v;
    if (v > threshold) lit += 1;
  }
  return { lit, mean: sum / (w * h) };
}

test.describe('Milestones 02–03 — lensing, disk, photon ring, glow', () => {
  test('boots with the real geodesic shader and no console or shader errors', async ({ page }) => {
    const { errors } = collectErrors(page);
    await openObservatory(page);
    await expect(page.getByTestId('physics-badge')).toContainText('SCHWARZSCHILD · GEODESIC');
    await expect(page.getByTestId('physics-badge')).toContainText('partly validated');
    await page.waitForTimeout(800);
    expect(errors).toEqual([]);
  });

  test('lensing switch: the secondary image under the shadow exists only with curved spacetime', async ({ page }) => {
    // Default view: 85° inclination. The region just below the shadow is dark in flat space; with lensing the
    // far side of the disk is bent underneath the hole (the lower arc of the reference picture).
    await prepare(page, { starfield: false });
    const below = { x0: 0.42, x1: 0.58, y0: 0.64, y1: 0.78 };

    const lensed = await litInBox(page, below);
    console.log(`lit pixels below the shadow, lensing on: ${lensed.lit}`);
    expect(lensed.lit).toBeGreaterThan(300);

    await page.getByRole('tab', { name: 'Light & disk' }).click();
    await page.getByRole('switch', { name: 'Gravitational lensing' }).click();
    await expect(page.getByTestId('physics-badge')).toContainText('FLAT · NO LENSING');
    const flat = await litInBox(page, below);
    console.log(`lit pixels below the shadow, lensing off: ${flat.lit}`);
    expect(flat.lit).toBe(0);

    await page.getByRole('radio', { name: 'Physics', exact: true }).click();
    await expect(page.getByTestId('physics-panel')).toContainText('background stars and the disk are NOT bent');
  });

  test('the sky is really bent: stars move near the hole and hardly at all in the far corner', async ({ page }) => {
    await prepare(page, { disk: false, starfield: true });
    const grab = async (x: number, y: number, w: number, h: number) => (await sampleRegion(page, x, y, w, h)).data;
    const { width, height } = await telemetry(page);
    const centre = [Math.floor(width * 0.3), Math.floor(height * 0.2), Math.floor(width * 0.4), Math.floor(height * 0.6)] as const;
    const corner = [0, 0, Math.floor(width * 0.15), Math.floor(height * 0.15)] as const;

    const lensedCentre = await grab(...centre);
    const lensedCorner = await grab(...corner);
    await setParams(page, { lensing: false });
    const flatCentre = await grab(...centre);
    const flatCorner = await grab(...corner);

    const differing = (a: number[], b: number[]) => {
      let n = 0;
      for (let i = 0; i < a.length; i += 4) if (Math.abs((a[i] ?? 0) - (b[i] ?? 0)) + Math.abs((a[i + 1] ?? 0) - (b[i + 1] ?? 0)) > 24) n += 1;
      return n / (a.length / 4);
    };
    const nearFraction = differing(lensedCentre, flatCentre);
    const farFraction = differing(lensedCorner, flatCorner);
    console.log(`pixels that differ lensed vs flat: near the hole ${(nearFraction * 100).toFixed(1)} %, far corner ${(farFraction * 100).toFixed(1)} %`);
    expect(nearFraction).toBeGreaterThan(0.2);
    expect(farFraction).toBeLessThan(0.1);
    expect(nearFraction).toBeGreaterThan(3 * farFraction);
  });

  test('accretion disk: lit annulus around the shadow, removed by the switch; nothing else is lit', async ({ page }) => {
    await prepare(page, { starfield: false });
    const on = await countLit(page, 30);
    console.log(`lit pixels, disk on: ${on.lit}/${on.total}`);
    expect(on.lit).toBeGreaterThan(0.03 * on.total);

    await setParams(page, { disk: false });
    const off = await countLit(page, 3);
    expect(off.lit).toBe(0); // no sky, no disk, no glow: pure black
  });

  test('photon ring: a thin bright line hugs the shadow edge (face-on view, disk bright, shadow dark)', async ({ page }) => {
    await prepare(page, { starfield: false });
    await page.evaluate(() => {
      window.__SINGULARITY__!.controller.setCameraState({ distance: 30, polar: 0.001, azimuth: 0, shiftX: 0, shiftY: 0 });
    });
    await settleCamera(page);
    const { width, height } = await telemetry(page);
    const cy = Math.floor(height / 2);
    const strip = await sampleRegion(page, Math.floor(width / 2), cy, Math.floor(width / 2), 1);
    const lum = (i: number) => (strip.data[i * 4] ?? 0) + (strip.data[i * 4 + 1] ?? 0) + (strip.data[i * 4 + 2] ?? 0);

    // Inside the shadow nothing is lit; the first lit pixel marks the critical curve (the n = 1 ring).
    let first = -1;
    for (let i = 0; i < strip.width; i++) {
      if (lum(i) > 30) {
        first = i;
        break;
      }
    }
    const d = 30;
    const alpha = Math.asin(((3 * Math.sqrt(3)) / d) * Math.sqrt(1 - 2 / d));
    const predicted = (Math.tan(alpha) * height) / (2 * Math.tan((45 * Math.PI) / 360));
    console.log(`photon ring at ${first}px from the centre, critical curve predicted at ${predicted.toFixed(1)}px`);
    expect(Math.abs(first - predicted)).toBeLessThan(3);
    expect(lum(Math.max(0, first - 6))).toBeLessThan(10); // dark inside

    // The primary disk image begins only beyond the shadow: an unlit gap of sky-dark pixels or dim ring separates them.
    let peak = 0;
    for (let i = first; i < Math.min(strip.width, first + 40); i++) peak = Math.max(peak, lum(i));
    expect(peak).toBeGreaterThan(60);
  });

  test('Doppler beaming: with physical g the approaching side is much brighter; damped is nearly symmetric', async ({ page }) => {
    await prepare(page, { starfield: false, doppler: 1 });
    const left = { x0: 0.12, x1: 0.34, y0: 0.5, y1: 0.58 };
    const right = { x0: 0.66, x1: 0.88, y0: 0.5, y1: 0.58 };
    const physL = (await litInBox(page, left)).mean;
    const physR = (await litInBox(page, right)).mean;
    await setParams(page, { doppler: 0 });
    const flatL = (await litInBox(page, left)).mean;
    const flatR = (await litInBox(page, right)).mean;
    console.log(`left/right mean: physical ${physL.toFixed(1)}/${physR.toFixed(1)}, no Doppler ${flatL.toFixed(1)}/${flatR.toFixed(1)}`);
    expect(physL / Math.max(physR, 0.01)).toBeGreaterThan(2.5);
    expect(flatL / Math.max(flatR, 0.01)).toBeGreaterThan(0.6);
    expect(flatL / Math.max(flatR, 0.01)).toBeLessThan(1.6);
  });

  test('the disk rotates with simulation time and freezes when paused', async ({ page }) => {
    await prepare(page, { starfield: false });
    const strip = async () => (await sampleRegion(page, 100, 300, 600, 12)).data.join(',');
    const a = await strip();
    await page.waitForTimeout(700);
    const b = await strip();
    expect(b).not.toBe(a);

    await page.getByTestId('pause').click();
    await page.waitForTimeout(300);
    const c = await strip();
    await page.waitForTimeout(500);
    const d = await strip();
    expect(d).toBe(c);
  });

  test('glow adds light around the bright disk and disappears at 0', async ({ page }) => {
    await prepare(page, { starfield: false, glow: 0 });
    const halo = { x0: 0.02, x1: 0.2, y0: 0.2, y1: 0.35 }; // dark corner above the disk's left end
    const without = await litInBox(page, halo, 6);
    await setParams(page, { glow: 1.2 });
    const withGlow = await litInBox(page, halo, 6);
    console.log(`halo lit pixels: glow off ${without.lit}, glow on ${withGlow.lit}`);
    expect(withGlow.mean).toBeGreaterThan(without.mean + 1);
  });

  test('frame time stays interactive at the default quality on a real GPU (default, face-on and close-up views)', async ({ page }) => {
    await openObservatory(page);
    await stopAutoOrbit(page);
    for (const [name, preset] of [['default', 'reset-view'], ['face-on', 'preset-face-on'], ['close-up', 'preset-close-up']] as const) {
      await page.getByTestId(preset).click();
      await settleCamera(page);
      await page.waitForTimeout(2200); // the disk keeps rotating, so frames keep coming
      const t = await telemetry(page);
      console.log(`${name}: GPU ${t.gpu}: ${t.fps.toFixed(0)} fps, ${t.frameMs.toFixed(1)} ms at ${t.width}x${t.height}`);
      expect(t.fps).toBeGreaterThan(0);
      if (!t.software) expect(t.frameMs, `${name} view`).toBeLessThan(40);
    }
  });
});

test.describe('GPU ↔ CPU validation of the integrator (V-06, V-10)', () => {
  /** Decode the 16-bit value written by the shader's debug modes: R·255 + G, scaled by 1/255. */
  const decode = (px: number[]) => ((px[0] ?? 0) + (px[1] ?? 0) / 255) / 255;

  // The GPU integrator is compared, pixel by pixel, with the float64 CPU tracer of the same algorithm (kerrRay.ts) for a
  // non-rotating hole and for three spins (prograde, retrograde, near-extremal). Rays that wind around the photon
  // region amplify float32 rounding by e^π per half turn, so rays with a large swept angle are not compared.
  // The close cameras (≈ 10 M, with the hole panned off to one side so that the picture shows sky) are where the frame
  // dragging at the observer (ZAMO velocity, ω ϖ ≈ 2a/r²) is large enough to matter.
  const cases = [
    { spin: 0, distance: 45, shiftX: 0 },
    { spin: 0.9, distance: 45, shiftX: 0 },
    { spin: -0.6, distance: 45, shiftX: 0 },
    { spin: 0.998, distance: 45, shiftX: 0 },
    { spin: 0.9, distance: 9, shiftX: 6 },
    { spin: -0.9, distance: 9, shiftX: 6 },
  ];
  for (const { spin, distance, shiftX } of cases) {
    test(`per-pixel deflection, capture/escape, first disk-hit radius and azimuth agree with the float64 Kerr tracer (spin ${spin}, camera at ${distance} M)`, async ({ page }) => {
      await prepare(page, { starfield: false, spin });
      await page.evaluate(({ d, sx }) => {
        window.__SINGULARITY__!.controller.setCameraState({ distance: d, polar: 1.25, azimuth: 0.7, shiftX: sx, shiftY: 0 });
      }, { d: distance, sx: shiftX });
      await settleCamera(page);

      const { width, height } = await telemetry(page);
      const points: Array<{ x: number; y: number }> = [];
      for (let y = 12; y < height; y += 24) for (let x = 12; x < width; x += 24) points.push({ x, y });

      const defl = await page.evaluate((pts) => window.__SINGULARITY__!.controller.sampleDebug(2, pts), points);
      const hits = await page.evaluate((pts) => window.__SINGULARITY__!.controller.sampleDebug(3, pts), points);
      const azimuths = await page.evaluate((pts) => window.__SINGULARITY__!.controller.sampleDebug(5, pts), points);

      const camera = defl.camera;
      const camPos = orbitPosition(camera);
      const inputs = { width: defl.width, height: defl.height, tanHalfFov: Math.tan(defl.fovY / 2), camera };
      const maxSteps = QUALITY_BUDGETS.medium.maxSteps; // 'medium' quality, the page default
      const isco = iscoRadius(spin);

      let comparedDeflection = 0;
      let comparedRadius = 0;
      let worstDeflection = 0;
      let worstRadius = 0;
      let worstAzimuth = 0;
      let statusMismatch = 0;
      let skippedWinding = 0;

      points.forEach((p, k) => {
        const dir = viewRayDirection(p.x, p.y, inputs);
        const cpu = traceKerrRay({ camPos, dir, spin, diskInner: isco, diskOuter: 30, maxSteps });
        const g = defl.pixels[k]!;
        const gpuStatus = (g[2] ?? 0) > 200 ? 'escaped' : (g[2] ?? 0) < 50 ? 'captured' : 'unresolved';

        if (cpu.winding > 3.5) {
          skippedWinding += 1;
          return;
        }
        if (cpu.status !== gpuStatus) statusMismatch += 1;

        if (cpu.status === 'escaped' && gpuStatus === 'escaped') {
          const diff = Math.abs(decode(g) * Math.PI - cpu.deflection!);
          worstDeflection = Math.max(worstDeflection, diff);
          comparedDeflection += 1;
        }

        // First crossing of the disk annulus: skip pixels with a crossing near an annulus edge (in/out flips there).
        const nearEdge = cpu.crossings.some((c) => Math.abs(c.radius - isco) < 0.2 * Math.max(1, isco / 6) || Math.abs(c.radius - 30) < 0.2);
        if (!nearEdge) {
          const firstCpu = cpu.crossings.find((c) => c.inDisk);
          const h = hits.pixels[k]!;
          const gpuHit = (h[2] ?? 0) > 200;
          expect(gpuHit, `disk-hit flag at pixel ${p.x},${p.y}`).toBe(firstCpu !== undefined);
          if (firstCpu && gpuHit) {
            const gpuRadius = decode(h) * 128;
            worstRadius = Math.max(worstRadius, Math.abs(gpuRadius - firstCpu.radius));
            const gpuAzimuth = decode(azimuths.pixels[k]!) * 2 * Math.PI; // fraction of a turn → radians, wrapped to [0, 2π)
            const dAz = Math.abs(((gpuAzimuth - firstCpu.azimuth + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
            worstAzimuth = Math.max(worstAzimuth, dAz);
            comparedRadius += 1;
          }
        }
      });

      console.log(
        `spin ${spin}: ${points.length} pixels; deflection compared ${comparedDeflection} (worst ${worstDeflection.toExponential(2)} rad), ` +
          `disk radius compared ${comparedRadius} (worst ${worstRadius.toExponential(2)} M, azimuth ${worstAzimuth.toExponential(2)} rad), status mismatches ${statusMismatch}, skipped (winding) ${skippedWinding}`,
      );
      expect(comparedDeflection).toBeGreaterThan(40);
      expect(comparedRadius).toBeGreaterThan(shiftX > 0 ? 20 : 40);
      expect(statusMismatch).toBe(0);
      expect(worstDeflection).toBeLessThan(2e-3);
      expect(worstRadius).toBeLessThan(0.05);
      expect(worstAzimuth).toBeLessThan(5e-3);
    });
  }

  test('the GPU uses the same integration constants as the CPU reference', async ({ page }) => {
    await openObservatory(page);
    const defines = await page.evaluate(() => {
      const c = window.__SINGULARITY__!.controller as unknown as { renderer: { bhScene: { material: { defines: Record<string, string> } } } };
      return c.renderer.bhScene.material.defines;
    });
    expect(Number(defines['ANGLE_STEP'])).toBe(KERR_RAY_SETTINGS.angleStep);
    expect(Number(defines['RADIAL_FRACTION'])).toBe(KERR_RAY_SETTINGS.radialFraction);
    expect(Number(defines['U_EXIT'])).toBe(1 / KERR_RAY_SETTINGS.rExit);
    expect(Number(defines['HORIZON_MARGIN'])).toBe(KERR_RAY_SETTINGS.horizonMargin);
    expect(Number(defines['RADIAL_FLOOR'])).toBe(KERR_RAY_SETTINGS.radialFloor);
    expect(Number(defines['FLOOR_MU'])).toBe(KERR_RAY_SETTINGS.floorOneMinusMu2);
    expect(Number(defines['FLOOR_LAMBDA'])).toBe(KERR_RAY_SETTINGS.floorLambda);
    expect(Number(defines['POLE_APPROACH'])).toBe(KERR_RAY_SETTINGS.poleApproach);
    expect(Number(defines['AZIMUTH_STEP'])).toBe(KERR_RAY_SETTINGS.azimuthStep);
    expect(Number(defines['FLOOR_SPEED'])).toBe(KERR_RAY_SETTINGS.floorSpeed);
    expect(Number(defines['WINDING_SUPERSAMPLE'])).toBe(KERR_RAY_SETTINGS.windingSupersample);
  });
});
