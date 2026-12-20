import { expect, test, type Page } from '@playwright/test';
import { orbitBasis, orbitPosition, type OrbitState } from '../../src/camera/orbitMath';
import { viewRayDirection } from '../../src/camera/viewRay';
import { traceKerrRay } from '../../src/physics/geodesics/kerrRay';
import { iscoRadius } from '../../src/physics/calculations/Kerr';
import { kerrFlux, kerrFluxPeak } from '../../src/physics/disk/kerrDisk';
import { kerrShadowPoints } from '../../src/physics/calculations/KerrShadow';
import { QUALITY_BUDGETS } from '../../src/simulation/SimulationState';
import { collectErrors, openObservatory, sampleRegion, setParams, settleCamera, stopAutoOrbit, telemetry } from './helpers';

/** Milestone 06: Kerr rotation — shadow shape, disk inner edge, sign conventions, controls, share link. */

async function prepare(page: Page, params: Parameters<typeof setParams>[1] = {}) {
  await openObservatory(page);
  await stopAutoOrbit(page);
  await setParams(page, { glow: 0, ...params });
  await settleCamera(page);
}

async function placeCamera(page: Page, camera: OrbitState) {
  await page.evaluate((c) => window.__SINGULARITY__!.controller.setCameraState(c), camera);
  await settleCamera(page);
}

/**
 * Radius, in pixels from the frame centre, at which the picture turns from the dark shadow to the (flat grey) sky,
 * along each picture-plane direction ψ (from `right` towards `up`). One full-frame read-back, analysed in the page.
 */
async function measureShadowEdge(page: Page, psis: number[], guessPx: number[]): Promise<number[]> {
  return page.evaluate(
    ([angles, guesses]) => {
      const c = window.__SINGULARITY__!.controller;
      const tel = window.__SINGULARITY__!.getTelemetry();
      const { data, width, height } = c.sampleRegion(0, 0, tel.width, tel.height);
      // pixel i is centred at i + ½: interpolate between centres
      const lum = (px: number, py: number) => {
        const x = px - 0.5;
        const y = py - 0.5;
        const x0 = Math.floor(x);
        const y0 = Math.floor(y);
        const fx = x - x0;
        const fy = y - y0;
        const at = (xx: number, yy: number) => {
          const i = (Math.min(height - 1, Math.max(0, yy)) * width + Math.min(width - 1, Math.max(0, xx))) * 4;
          return (data[i] ?? 0) + (data[i + 1] ?? 0) + (data[i + 2] ?? 0);
        };
        return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
      };
      const cx = width / 2;
      const cy = height / 2;
      return (angles as number[]).map((psi, k) => {
        const dx = Math.cos(psi);
        const dy = -Math.sin(psi); // image y grows downwards
        const g = (guesses as number[])[k]!;
        const sky = lum(cx + dx * g * 1.35, cy + dy * g * 1.35);
        for (let r = 0; r < g * 1.5; r += 0.25) {
          if (lum(cx + dx * r, cy + dy * r) > 0.5 * sky) return r;
        }
        return -1;
      });
    },
    [psis, guessPx] as const,
  );
}

/**
 * What the GPU *integrator* decides along each picture-plane direction (debug mode 2: captured / escaped / out of steps),
 * independent of the shadow mask: the largest radius (px) still captured and the smallest radius that escaped.
 */
async function measureIntegratorEdge(page: Page, psis: number[], guessPx: number[]) {
  const { width, height } = await telemetry(page);
  const cx = width / 2;
  const cy = height / 2;
  const points: Array<{ x: number; y: number }> = [];
  const radii: number[][] = [];
  psis.forEach((psi, k) => {
    const g = guessPx[k]!;
    const rs: number[] = [];
    for (let r = 0.7 * g; r < 1.25 * g; r += 0.4) {
      rs.push(r);
      points.push({ x: Math.floor(cx + Math.cos(psi) * r), y: Math.floor(cy - Math.sin(psi) * r) });
    }
    radii.push(rs);
  });
  const dbg = await page.evaluate((pts) => window.__SINGULARITY__!.controller.sampleDebug(2, pts), points);
  let k0 = 0;
  return psis.map((_, k) => {
    let lastCaptured = -1;
    let firstEscaped = Infinity;
    radii[k]!.forEach((r, i) => {
      const blue = dbg.pixels[k0 + i]![2] ?? 0;
      if (blue < 50) lastCaptured = Math.max(lastCaptured, r);
      if (blue > 200) firstEscaped = Math.min(firstEscaped, r);
    });
    k0 += radii[k]!.length;
    return { lastCaptured, firstEscaped };
  });
}

test.describe('Milestone 06 — Kerr black hole', () => {
  test('the dark shadow edge drawn by the GPU lies on Bardeen\u2019s analytic curve (spin 0.9, −0.6, 0.998)', async ({ page }) => {
    await prepare(page, { starfield: false, disk: false });
    await page.evaluate(() => window.__SINGULARITY__!.controller.setDebugFlatSky(true));
    const { height } = await telemetry(page);
    const fovY = (45 * Math.PI) / 180;
    const toPx = (rho: number) => (Math.tan(rho) * height) / 2 / Math.tan(fovY / 2);

    for (const [spin, camera] of [
      [0.9, { distance: 40, polar: 1.25, azimuth: 0.6, shiftX: 0, shiftY: 0 }],
      [-0.6, { distance: 30, polar: 1.0, azimuth: 2.0, shiftX: 0, shiftY: 0 }],
      [0.998, { distance: 60, polar: 1.5, azimuth: 4.0, shiftX: 0, shiftY: 0 }],
    ] as const) {
      await setParams(page, { spin });
      await placeCamera(page, camera);
      const view = (await page.evaluate(() => ({ ...window.__SINGULARITY__!.controller.camera.state }))) as OrbitState;
      const b = orbitBasis(view);
      const pts = kerrShadowPoints({ camPos: orbitPosition(view), right: b.right, up: b.up, forward: b.forward }, spin, 800).sort((p, q) => p.psi - q.psi);
      const psis: number[] = [];
      const expected: number[] = [];
      for (let i = 0; i < 24; i++) {
        const target = -Math.PI + ((i + 0.5) / 24) * 2 * Math.PI;
        const p = pts.reduce((best, q) => (Math.abs(q.psi - target) < Math.abs(best.psi - target) ? q : best));
        psis.push(p.psi);
        expected.push(toPx(p.rho));
      }
      const measured = await measureShadowEdge(page, psis, expected);
      const errors = measured.map((m, k) => m - expected[k]!);
      const worst = Math.max(...errors.map(Math.abs));
      console.log(`spin ${spin}: shadow edge, ${psis.length} directions, worst |GPU − analytic| = ${worst.toFixed(2)} px (radius ${Math.min(...expected).toFixed(0)}–${Math.max(...expected).toFixed(0)} px)`);
      console.log('  errors by direction (px):', errors.map((e, k) => `${(psis[k]! * 180 / Math.PI).toFixed(0)}°:${e.toFixed(2)}`).join(' '));
      expect(measured.every((m) => m > 0)).toBe(true);
      expect(Math.max(...expected) - Math.min(...expected)).toBeGreaterThan(spin === 0.998 ? 4 : 2); // it really is not a circle
      expect(worst).toBeLessThan(0.7);

      // and the integrator itself, before the mask: nothing outside the curve is captured and nothing inside escapes.
      // (Rays within ~1.5 px of the edge wind so often that the step budget ends first: they are 'out of steps', neither.)
      const edges = await measureIntegratorEdge(page, psis, expected);
      let capturedOutside = 0;
      let escapedInside = 0;
      let widest = 0;
      edges.forEach((e, k) => {
        capturedOutside = Math.max(capturedOutside, e.lastCaptured - expected[k]!);
        escapedInside = Math.max(escapedInside, expected[k]! - e.firstEscaped);
        widest = Math.max(widest, expected[k]! - e.lastCaptured);
      });
      console.log(`  integrator: captured beyond the curve by ${capturedOutside.toFixed(2)} px, escaped inside it by ${escapedInside.toFixed(2)} px, unresolved band up to ${widest.toFixed(2)} px wide`);
      expect(capturedOutside).toBeLessThan(0.6);
      expect(escapedInside).toBeLessThan(0.6);
      expect(widest).toBeLessThan(3.0);
    }
  });

  test('reversing the spin mirrors the picture (the shadow is the same curve reflected left↔right)', async ({ page }) => {
    await prepare(page, { starfield: false, disk: false });
    await page.evaluate(() => window.__SINGULARITY__!.controller.setDebugFlatSky(true));
    // Camera in the equatorial plane: the mirror then maps the view onto itself.
    await placeCamera(page, { distance: 40, polar: Math.PI / 2, azimuth: 0.6, shiftX: 0, shiftY: 0 });
    const { height } = await telemetry(page);
    const guess = (Math.tan(Math.asin(5.2 / 40)) * height) / 2 / Math.tan((45 * Math.PI) / 360);
    const psis = [0, 0.4, 0.9, 1.4, Math.PI / 2];
    const mirror = psis.map((p) => Math.PI - p);
    await setParams(page, { spin: 0.9 });
    const plus = await measureShadowEdge(page, psis, psis.map(() => guess));
    const plusMirror = await measureShadowEdge(page, mirror, mirror.map(() => guess));
    await setParams(page, { spin: -0.9 });
    const minus = await measureShadowEdge(page, psis, psis.map(() => guess));
    console.log(`edge radii (px) spin +0.9 at ψ: ${plus.map((x) => x.toFixed(1))}; spin −0.9 at π−ψ: ${(await measureShadowEdge(page, mirror, mirror.map(() => guess))).map((x) => x.toFixed(1))}`);
    const minusMirror = await measureShadowEdge(page, mirror, mirror.map(() => guess));
    plus.forEach((v, k) => expect(Math.abs(v - minusMirror[k]!), `ψ = ${psis[k]}`).toBeLessThan(1.0));
    // and it is not symmetric by itself: the two sides of one hole differ clearly
    expect(Math.abs(plus[0]! - plusMirror[0]!)).toBeGreaterThan(8);
    void minus;
  });

  test('the disk\u2019s inner edge is the ISCO of the chosen spin (face-on, first disk hit)', async ({ page }) => {
    await prepare(page, { starfield: false });
    await placeCamera(page, { distance: 50, polar: 0.001, azimuth: 0, shiftX: 0, shiftY: 0 });
    const { width, height } = await telemetry(page);
    const decode = (px: number[]) => ((px[0] ?? 0) + (px[1] ?? 0) / 255) / 255;
    for (const spin of [0, 0.5, 0.9, 0.998, -0.5, -0.998]) {
      await setParams(page, { spin });
      await page.waitForTimeout(150);
      const points: Array<{ x: number; y: number }> = [];
      for (let x = Math.floor(width / 2); x < width - 1; x += 1) points.push({ x, y: Math.floor(height / 2) });
      const dbg = await page.evaluate((pts) => window.__SINGULARITY__!.controller.sampleDebug(3, pts), points);
      const radii = dbg.pixels.filter((p) => (p[2] ?? 0) > 200).map((p) => decode(p) * 128);
      const innermost = Math.min(...radii);
      const isco = iscoRadius(spin);
      console.log(`spin ${spin}: innermost disk radius seen ${innermost.toFixed(3)} M, ISCO ${isco.toFixed(3)} M`);
      expect(innermost).toBeGreaterThanOrEqual(isco - 0.02);
      expect(innermost).toBeLessThan(isco + 0.2 * Math.max(1, isco / 3));
    }
  });

  // A view with the spin axis in the picture: the rays of the centre column pass within ~10⁻³ of the axis, where dφ/dσ = λ/sin²θ
  // is a narrow spike. They once got a random azimuth (a one-to-six pixel wide seam through the disk) because (a) 1 − μ² in
  // single precision is useless there and (b) a step sized by the local rate can jump over the spike.
  const seamViews: Array<{ name: string; spin: number; camera: OrbitState }> = [
    { name: 'a = 0.9, 14 M, 20° from the axis', spin: 0.9, camera: { distance: 14, polar: 0.35, azimuth: 3.1, shiftX: 0, shiftY: -5 } },
    { name: 'a = 0, 12 M, 26° from the axis', spin: 0, camera: { distance: 12, polar: 0.45, azimuth: 0, shiftX: 0, shiftY: -5 } },
    { name: 'a = 0.998, 25 M, 11° from the axis', spin: 0.998, camera: { distance: 25, polar: 0.2, azimuth: 0.7, shiftX: 0, shiftY: -3 } },
  ];
  for (const view of seamViews) {
    test(`no seam along the spin axis: GPU radius and azimuth across the centre strip follow the float64 tracer (${view.name})`, async ({ page }) => {
      await prepare(page, { starfield: false, spin: view.spin });
      await placeCamera(page, view.camera);
      const { width, height } = await telemetry(page);
      const cx = Math.floor(width / 2);
      const points: Array<{ x: number; y: number }> = [];
      for (let y = 40; y < height - 40; y += 20) for (let dx = -9; dx <= 9; dx++) points.push({ x: cx + dx, y });
      const hits = await page.evaluate((p) => window.__SINGULARITY__!.controller.sampleDebug(3, p), points);
      const azimuths = await page.evaluate((p) => window.__SINGULARITY__!.controller.sampleDebug(5, p), points);
      const camPos = orbitPosition(hits.camera);
      const inputs = { width: hits.width, height: hits.height, tanHalfFov: Math.tan(hits.fovY / 2), camera: hits.camera };
      const isco = iscoRadius(view.spin);
      const decode = (px: number[]) => ((px[0] ?? 0) + (px[1] ?? 0) / 255) / 255;
      let compared = 0;
      let worstRadius = 0;
      let worstAzimuth = 0;
      let hitMismatch = 0;
      let nearAxisCompared = 0;
      points.forEach((p, k) => {
        const dir = viewRayDirection(p.x, p.y, inputs);
        const cpu = traceKerrRay({ camPos, dir, spin: view.spin, diskInner: isco, diskOuter: 30, maxSteps: QUALITY_BUDGETS.medium.maxSteps });
        if (cpu.winding > 3.5) return; // rays that wind around the photon region amplify float32 rounding
        const first = cpu.crossings.find((c) => c.inDisk);
        const nearEdge = cpu.crossings.some((c) => Math.abs(c.radius - isco) < 0.2 * Math.max(1, isco / 6) || Math.abs(c.radius - 30) < 0.2);
        if (nearEdge) return;
        const h = hits.pixels[k]!;
        const gpuHit = (h[2] ?? 0) > 200;
        if (gpuHit !== (first !== undefined)) hitMismatch += 1;
        if (!first || !gpuHit) return;
        const dAz = Math.abs(((decode(azimuths.pixels[k]!) * 2 * Math.PI - first.azimuth + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
        worstRadius = Math.max(worstRadius, Math.abs(decode(h) * 128 - first.radius));
        worstAzimuth = Math.max(worstAzimuth, dAz);
        compared += 1;
        if (Math.abs(p.x - cx) <= 4) nearAxisCompared += 1;
      });
      console.log(`${view.name}: ${compared} rays compared (${nearAxisCompared} within 4 px of the axis plane), worst radius ${worstRadius.toExponential(2)} M, worst azimuth ${((worstAzimuth * 180) / Math.PI).toFixed(3)}°, hit mismatches ${hitMismatch}`);
      expect(compared).toBeGreaterThan(60);
      expect(nearAxisCompared).toBeGreaterThan(10);
      expect(hitMismatch).toBe(0);
      expect(worstRadius).toBeLessThan(0.05);
      expect(worstAzimuth).toBeLessThan((0.5 * Math.PI) / 180);
    });
  }

  test('the disk flux the shader reads from its table is the Page–Thorne flux of the chosen spin (face-on, first disk hit)', async ({ page }) => {
    await prepare(page, { starfield: false });
    await placeCamera(page, { distance: 50, polar: 0.001, azimuth: 0, shiftX: 0, shiftY: 0 });
    const { width, height } = await telemetry(page);
    const decode = (px: number[]) => ((px[0] ?? 0) + (px[1] ?? 0) / 255) / 255;
    for (const spin of [0, 0.9, 0.998, -0.7]) {
      await setParams(page, { spin });
      await page.waitForTimeout(150);
      const points: Array<{ x: number; y: number }> = [];
      for (let x = Math.floor(width / 2) + 2; x < width - 1; x += 2) points.push({ x, y: Math.floor(height / 2) });
      const radius = await page.evaluate((pts) => window.__SINGULARITY__!.controller.sampleDebug(3, pts), points);
      const flux = await page.evaluate((pts) => window.__SINGULARITY__!.controller.sampleDebug(4, pts), points);
      const peak = kerrFluxPeak(spin);
      let compared = 0;
      let worst = 0;
      let sawPeak = 0;
      points.forEach((_, k) => {
        if ((radius.pixels[k]![2] ?? 0) < 200) return;
        const r = decode(radius.pixels[k]!) * 128;
        const exact = kerrFlux(r, spin) / peak.flux;
        sawPeak = Math.max(sawPeak, decode(flux.pixels[k]!));
        if (exact < 0.05) return; // near the ISCO the 16-bit radius read-back (0.0005 M) is a large fraction of r − r_isco
        worst = Math.max(worst, Math.abs(decode(flux.pixels[k]!) - exact) / exact);
        compared += 1;
      });
      console.log(`spin ${spin}: ${compared} pixels compared, worst relative difference of F/F_max ${worst.toExponential(2)}, largest value seen ${sawPeak.toFixed(3)} (peak at ${peak.radius.toFixed(2)} M)`);
      expect(compared).toBeGreaterThan(30);
      expect(worst).toBeLessThan(0.02);
      expect(sawPeak).toBeGreaterThan(0.97);
      expect(sawPeak).toBeLessThanOrEqual(1.005);
    }
  });

  test('the approaching side is the brighter one for both signs of the spin (the disk always turns the same way)', async ({ page }) => {
    await prepare(page, { starfield: false, doppler: 1 });
    await placeCamera(page, { distance: 45, polar: 1.3, azimuth: 0, shiftX: 0, shiftY: 0 });
    const side = async () => {
      const { width, height } = await telemetry(page);
      const strip = async (x0: number, x1: number) => {
        const r = await sampleRegion(page, Math.floor(x0 * width), Math.floor(0.49 * height), Math.floor((x1 - x0) * width), Math.floor(0.12 * height));
        let s = 0;
        for (let i = 0; i < r.data.length; i += 4) s += (r.data[i] ?? 0) + (r.data[i + 1] ?? 0) + (r.data[i + 2] ?? 0);
        return s / (r.data.length / 4);
      };
      return { left: await strip(0.1, 0.34), right: await strip(0.66, 0.9) };
    };
    for (const spin of [0, 0.9, -0.9]) {
      await setParams(page, { spin });
      const { left, right } = await side();
      console.log(`spin ${spin}: mean brightness left ${left.toFixed(1)}, right ${right.toFixed(1)}`);
      expect(left / Math.max(right, 0.01)).toBeGreaterThan(1.8);
    }
  });

  test('the spin slider, presets, badge, share link and Reset', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const errors = collectErrors(page);
    await openObservatory(page);
    const badge = page.getByTestId('physics-badge');
    await expect(badge).toContainText('SCHWARZSCHILD');

    await page.getByRole('button', { name: '0.9', exact: true }).click();
    await expect(badge).toContainText('KERR · GEODESIC');
    expect((await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.spin))).toBeCloseTo(0.9, 6);
    await expect(page.locator('.readout', { hasText: 'Spin a/M' })).toContainText('0.9');
    await expect(page.locator('.readout', { hasText: 'ISCO' })).toContainText('2.32 M');

    await page.getByRole('button', { name: '−0.9', exact: true }).click();
    expect((await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.spin))).toBeCloseTo(-0.9, 6);
    await expect(page.locator('.readout', { hasText: 'ISCO' })).toContainText('8.72 M');

    // the slider reaches both ends and the middle
    const slider = page.getByLabel('Spin a/M').first();
    await slider.fill('1');
    expect((await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.spin))).toBeCloseTo(0.998, 6);
    await slider.fill('0.5');
    expect(Math.abs(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.spin))).toBeLessThan(0.002);

    // the share link carries the spin and reopens it in a fresh page
    await page.getByRole('button', { name: '0.5', exact: true }).click();
    await page.getByRole('tab', { name: 'Tools' }).click();
    await page.getByTestId('copy-link').click();
    await expect(page.getByTestId('notice')).toContainText('Link copied');
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(/[&#]sp=0\.5(&|$)/);
    const other = await context.newPage();
    const otherErrors = collectErrors(other);
    await other.goto(link.replace('/#', '/?debug#'));
    await expect(other.locator('canvas.bh-canvas')).toHaveAttribute('data-ready', 'true', { timeout: 75_000 });
    expect(await other.evaluate(() => window.__SINGULARITY__!.store.getState().params.spin)).toBeCloseTo(0.5, 6);
    await expect(other.getByTestId('physics-badge')).toContainText('KERR · GEODESIC');
    expect(otherErrors.errors).toEqual([]);
    await other.close();

    // a spin outside the allowed range in a hand-edited link is clamped, not trusted
    const wild = await context.newPage();
    await wild.goto(link.replace('/#', '/?debug#').replace('sp=0.5', 'sp=7'));
    await expect(wild.locator('canvas.bh-canvas')).toHaveAttribute('data-ready', 'true', { timeout: 75_000 });
    expect(await wild.evaluate(() => window.__SINGULARITY__!.store.getState().params.spin)).toBeCloseTo(0.998, 6);
    await wild.close();

    // Reset puts the spin back to zero
    await page.getByTestId('reset-settings').click();
    expect(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.spin)).toBe(0);
    await expect(badge).toContainText('SCHWARZSCHILD');
    expect(errors.errors).toEqual([]);
  });

  test('frame time with a fast spin stays interactive (default and close-up views, spin 0.9 and 0.998)', async ({ page }) => {
    await openObservatory(page);
    await stopAutoOrbit(page);
    for (const spin of [0.9, 0.998]) {
      await setParams(page, { spin });
      for (const [name, preset] of [['default', 'reset-view'], ['close-up', 'preset-close-up']] as const) {
        await page.getByTestId(preset).click();
        await settleCamera(page);
        await page.waitForTimeout(2200);
        const t = await telemetry(page);
        console.log(`spin ${spin}, ${name}: ${t.fps.toFixed(0)} fps, ${t.frameMs.toFixed(1)} ms at ${t.width}x${t.height}`);
        if (!t.software) expect(t.frameMs, `spin ${spin}, ${name} view`).toBeLessThan(40);
      }
    }
  });
});
