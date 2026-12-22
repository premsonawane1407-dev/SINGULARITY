import { expect, test } from '@playwright/test';
import { collectErrors, countLit, liveView, openObservatory, sample, sampleRegion, setParams, settleCamera, stopAutoOrbit, telemetry } from './helpers';

test.describe('Milestone 01 — foundation', () => {
  test('boots on WebGL2 with no console errors and reports the GPU', async ({ page }) => {
    const { errors } = collectErrors(page);
    await openObservatory(page);

    const t = await telemetry(page);
    console.log(`GPU: ${t.gpu}  buffer: ${t.width}x${t.height} @${t.pixelRatio.toFixed(2)}  software: ${t.software}`);
    expect(t.width).toBeGreaterThan(100);
    expect(t.height).toBeGreaterThan(100);

    const isWebGL2 = await page.evaluate(() => {
      const gl = (document.querySelector('canvas.bh-canvas') as HTMLCanvasElement).getContext('webgl2');
      return gl instanceof WebGL2RenderingContext;
    });
    expect(isWebGL2).toBe(true);

    await expect(page.getByRole('heading', { name: 'THE SINGULARITY' })).toBeVisible();
    await expect(page.getByTestId('physics-badge')).toContainText('SCHWARZSCHILD');
    expect(errors).toEqual([]);
  });

  test('the event-horizon shadow is exactly black, the sky is not', async ({ page }) => {
    await openObservatory(page);
    await stopAutoOrbit(page);
    await setParams(page, { glow: 0, disk: false }); // bloom would lift the black; the disk is covered by blackhole.spec.ts
    const { width, height } = await telemetry(page);

    // Centre of the screen is inside the shadow (default pan = 0).
    const centre = await sample(page, [{ x: width / 2, y: height / 2 }]);
    expect(centre.pixels[0]!.slice(0, 3)).toEqual([0, 0, 0]);

    // Whole frame, analysed inside the page: some pixels must contain stars.
    const on = await countLit(page, 30);
    console.log(`lit pixels with starfield on: ${on.lit}/${on.total}`);
    expect(on.lit).toBeGreaterThan(5);

    // Starfield toggle really removes the sky (the disc stays black, so nothing is lit at all).
    await page.getByRole('tab', { name: 'Tools' }).click(); // quality, exposure and starfield live in the Tools tab
    await page.getByRole('switch', { name: 'Starfield' }).click();
    const off = await countLit(page, 3);
    expect(off.lit).toBe(0);
  });

  test('GPU shadow radius matches the CPU analytic formula (first CPU↔GPU validation)', async ({ page }) => {
    await openObservatory(page);
    await stopAutoOrbit(page); // a drifting camera never 'settles'
    await setParams(page, { glow: 0, disk: false });
    await page.evaluate(() => {
      const c = window.__SINGULARITY__!.controller;
      c.setDebugFlatSky(true);
    });

    // With lensing ON this edge is produced by the geodesic integrator (capture at the horizon), so the
    // test validates the GLSL integration; with lensing OFF it is the analytic disc. Both must agree with the formula.
    for (const [lensing, distance] of [[true, 12], [true, 30], [true, 60], [true, 160], [false, 60]] as const) {
      await setParams(page, { lensing });
      await page.evaluate((d) => {
        window.__SINGULARITY__!.controller.setCameraState({ distance: d, polar: 1.3, azimuth: 0.4, shiftX: 0, shiftY: 0 });
      }, distance);
      await settleCamera(page);

      const { width, height } = await telemetry(page);
      const y = Math.floor(height / 2);
      const half = Math.floor(width / 2);
      const strip = await sampleRegion(page, half, y, half, 1); // one read-back for the whole radius
      // First pixel (from the centre outwards) that is lit above half the sky level.
      let firstLit = -1;
      for (let i = 0; i < strip.width; i++) {
        if ((strip.data[i * 4] ?? 0) > 60) {
          firstLit = i;
          break;
        }
      }
      expect(firstLit).toBeGreaterThan(0);

      // Predicted radius in drawing-buffer pixels: r = tan(α)·H / (2·tan(fov/2)).
      const alpha = await page.evaluate((d) => {
        // Same closed form as src/physics/calculations/PhotonSphere.ts, evaluated independently here.
        const s = (3 * Math.sqrt(3) / d) * Math.sqrt(1 - 2 / d);
        return Math.asin(s);
      }, distance);
      const predicted = (Math.tan(alpha) * height) / (2 * Math.tan((45 * Math.PI) / 360));
      console.log(`lensing=${lensing} d=${distance} M: measured ${firstLit}px, predicted ${predicted.toFixed(2)}px`);
      expect(Math.abs(firstLit - predicted)).toBeLessThan(2);
    }
  });

  test('mouse drag orbits, wheel zooms, distance is clamped at the photon sphere', async ({ page }) => {
    await openObservatory(page);
    await page.getByTestId('auto-orbit').click(); // stop drift so the test is deterministic
    const before = await liveView(page);

    const box = (await page.locator('canvas.bh-canvas').boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 160, cy - 60, { steps: 12 });
    await page.mouse.up();
    await settleCamera(page);
    const dragged = await liveView(page);
    expect(dragged.camera.azimuth).not.toBeCloseTo(before.camera.azimuth, 2);
    expect(dragged.camera.polar).toBeGreaterThan(before.camera.polar); // dragging up lowers the camera

    await page.mouse.wheel(0, -400);
    await settleCamera(page);
    const zoomedIn = await liveView(page);
    expect(zoomedIn.camera.distance).toBeLessThan(dragged.camera.distance);

    for (let i = 0; i < 40; i++) await page.mouse.wheel(0, -400);
    await settleCamera(page);
    const limit = await liveView(page);
    expect(limit.camera.distance).toBeGreaterThanOrEqual(3 - 1e-6);
    expect(limit.camera.distance).toBeLessThan(3.2);

    // Right-drag pans (image-plane shift) without changing the distance.
    const d0 = limit.camera.distance;
    await page.mouse.move(cx, cy);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(cx + 120, cy + 40, { steps: 8 });
    await page.mouse.up({ button: 'right' });
    await settleCamera(page);
    const panned = await liveView(page);
    expect(panned.camera.shiftX).toBeGreaterThan(0.1);
    expect(panned.camera.shiftY).toBeLessThan(-0.05);
    expect(panned.camera.distance).toBeCloseTo(d0, 3);
  });

  test('camera presets fly to the right inclination; reset returns to the default view', async ({ page }) => {
    await openObservatory(page);
    await page.getByTestId('auto-orbit').click();

    await page.getByTestId('preset-face-on').click();
    await settleCamera(page);
    expect((await liveView(page)).camera.polar).toBeLessThan(0.05);

    await page.getByTestId('preset-edge-on').click();
    await settleCamera(page);
    const edge = await liveView(page);
    expect((edge.camera.polar * 180) / Math.PI).toBeCloseTo(88, 0);

    await page.getByTestId('preset-close-up').click();
    await settleCamera(page);
    expect((await liveView(page)).camera.distance).toBeCloseTo(14, 0);

    await page.getByTestId('reset-view').click();
    await settleCamera(page);
    const reset = await liveView(page);
    expect(reset.camera.distance).toBeCloseTo(60, 0);
    expect((reset.camera.polar * 180) / Math.PI).toBeCloseTo(85, 0);
  });

  test('pause freezes the simulation clock and time multiplier scales it', async ({ page }) => {
    await openObservatory(page);

    await page.waitForTimeout(900);
    const running = (await telemetry(page)).simTime;
    expect(running).toBeGreaterThan(0.3);

    await page.getByTestId('pause').click();
    await page.waitForTimeout(500); // let telemetry publish the paused value
    const a = (await telemetry(page)).simTime;
    await page.waitForTimeout(900);
    const b = (await telemetry(page)).simTime;
    expect(b).toBeCloseTo(a, 1);

    await page.getByTestId('pause').click();
    await page.getByRole('radiogroup', { name: 'Time multiplier' }).getByRole('radio', { name: '4×' }).click();
    const t0 = (await telemetry(page)).simTime;
    await page.waitForTimeout(1000);
    const t1 = (await telemetry(page)).simTime;
    expect(t1 - t0).toBeGreaterThan(2.8); // ≈ 4 s of simulation time per real second
  });

  test('mass slider rescales the physical readouts; presets and quality work', async ({ page }) => {
    await openObservatory(page);
    const horizon = page.locator('.readout', { hasText: 'Event horizon' });

    await page.getByRole('button', { name: 'Stellar' }).click();
    await expect(horizon).toContainText('29.5 km'); // 2 × 1476.6 m × 10

    await page.getByRole('button', { name: 'M87*' }).click();
    await expect(horizon).toContainText('128 AU');

    await page.getByRole('tab', { name: 'Tools' }).click();
    await page.getByRole('radio', { name: 'Low', exact: true }).first().click();
    const low = await telemetry(page);
    await page.getByRole('radio', { name: 'High', exact: true }).first().click();
    await expect.poll(async () => (await telemetry(page)).width).toBeGreaterThan(low.width);
  });

  test('Physics mode, settings and hide-interface all respond', async ({ page }) => {
    await openObservatory(page);

    await page.getByRole('radio', { name: 'Physics', exact: true }).click();
    const panel = page.getByTestId('physics-panel');
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('partly validated');
    await expect(panel).toContainText('SCHWARZSCHILD · GEODESIC');
    await expect(panel).toContainText('Disk colours and streaks are artistic');
    await page.keyboard.press('p');
    await expect(panel).toBeHidden();

    await page.getByTestId('settings').click();
    await expect(page.getByTestId('settings-popover')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('settings-popover')).toBeHidden();

    await page.keyboard.press('h');
    await expect(page.getByText('Interface hidden')).toBeVisible();
    await page.keyboard.press('h');
    await expect(page.getByText('Interface hidden')).toBeHidden();
  });

  test('shows a clear message when WebGL 2 is unavailable', async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        if (type === 'webgl2') return null;
        return (original as (...a: unknown[]) => unknown).call(this, type, ...rest) as RenderingContext | null;
      } as typeof original;
    });
    await page.goto('/?zone=blackhole');
    await expect(page.getByTestId('status-unsupported')).toBeVisible();
    await expect(page.getByTestId('status-unsupported')).toContainText('WebGL 2');
  });

  test('a paused, still scene stops rendering (idle) and resumes on interaction', async ({ page }) => {
    await openObservatory(page);
    await page.getByTestId('auto-orbit').click();
    await page.getByTestId('pause').click();
    await settleCamera(page);
    await expect.poll(async () => (await telemetry(page)).idle, { timeout: 5000 }).toBe(true);

    await page.keyboard.press('3'); // preset → camera moves → renders again
    await expect.poll(async () => (await telemetry(page)).idle, { timeout: 5000 }).toBe(false);
  });
});
