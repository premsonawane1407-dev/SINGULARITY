import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { collectErrors, openObservatory, sampleRegion, setParams, settleCamera, stopAutoOrbit, telemetry } from './helpers';

/** Milestone 04 — interactive observatory: overlays, disk size, shareable links, image export, reset, hotkeys. */

async function prepare(page: Page, params: Parameters<typeof setParams>[1] = {}) {
  await openObservatory(page);
  await stopAutoOrbit(page);
  await setParams(page, { glow: 0, ...params });
  await settleCamera(page);
}

const FULL = { x0: 0, y0: 0, x1: 1, y1: 1 };

async function amberPixels(page: Page, box = FULL) {
  return page.evaluate((b) => window.__SINGULARITY__!.controller.countPixelsIn(b, 'amber').count, box);
}

async function litPixels(page: Page, box = FULL) {
  return page.evaluate((b) => window.__SINGULARITY__!.controller.countPixelsIn(b, 'lit').count, box);
}

async function openTools(page: Page) {
  await page.getByRole('tab', { name: 'Tools' }).click();
}

async function params(page: Page) {
  return page.evaluate(() => ({ ...window.__SINGULARITY__!.store.getState().params }));
}

/** Pixel distance from the frame centre of the first lit pixel on a horizontal strip (face-on view). */
async function firstLitFromCentre(page: Page, threshold = 30): Promise<number> {
  const { width, height } = await telemetry(page);
  const strip = await sampleRegion(page, Math.floor(width / 2), Math.floor(height / 2), Math.floor(width / 2), 1);
  for (let i = 0; i < strip.width; i++) {
    const lum = (strip.data[i * 4] ?? 0) + (strip.data[i * 4 + 1] ?? 0) + (strip.data[i * 4 + 2] ?? 0);
    if (lum > threshold) return i;
  }
  return -1;
}

async function faceOn(page: Page, distance = 30) {
  await page.evaluate((d) => {
    window.__SINGULARITY__!.controller.setCameraState({ distance: d, polar: 0.001, azimuth: 0, shiftX: 0, shiftY: 0 });
  }, distance);
  await settleCamera(page);
}

test.describe('Milestone 04 — overlays', () => {
  test('radius rings: amber lines in the disk plane, off by default, bent by lensing like the disk itself', async ({ page }) => {
    await prepare(page, { disk: false, starfield: false });
    expect(await litPixels(page)).toBe(0); // disk off, sky off, no overlay: pure black
    expect(await amberPixels(page)).toBe(0);

    await setParams(page, { overlayRings: true });
    const on = await amberPixels(page);
    console.log(`amber pixels with rings on: ${on}`);
    expect(on).toBeGreaterThan(150);

    // The lower arc: the far side of the disk plane is lensed under the shadow, so its rings appear there too.
    const below = { x0: 0.38, x1: 0.62, y0: 0.62, y1: 0.8 };
    expect(await amberPixels(page, below)).toBeGreaterThan(5);
    await page.getByRole('tab', { name: 'Light & disk' }).click();
    await page.getByRole('switch', { name: 'Gravitational lensing' }).click();
    expect(await amberPixels(page, below)).toBe(0); // flat space: nothing under the shadow
    expect(await amberPixels(page)).toBeGreaterThan(50); // …but the rings are still drawn

    await setParams(page, { overlayRings: false });
    expect(await amberPixels(page)).toBe(0);
  });

  test('critical curve: the analytic shadow edge coincides with the integrated photon ring', async ({ page }) => {
    await prepare(page, { starfield: false });
    await faceOn(page, 30);
    const { height } = await telemetry(page);
    const alpha = Math.asin(((3 * Math.sqrt(3)) / 30) * Math.sqrt(1 - 2 / 30));
    const predicted = (Math.tan(alpha) * height) / (2 * Math.tan((45 * Math.PI) / 360));

    // The ray-traced photon ring of the disk, overlay off…
    const ring = await firstLitFromCentre(page);
    // …and the analytic curve alone (no disk), overlay on.
    await setParams(page, { disk: false, overlayCritical: true });
    const curve = await firstLitFromCentre(page);
    console.log(`photon ring at ${ring}px, overlay at ${curve}px, formula ${predicted.toFixed(1)}px`);
    expect(Math.abs(curve - predicted)).toBeLessThan(3);
    expect(Math.abs(ring - curve)).toBeLessThanOrEqual(3);

    // Nothing but the thin line is drawn: a horizontal slice through the shadow interior stays black.
    const { width } = await telemetry(page);
    const inside = await sampleRegion(page, Math.floor(width / 2 - predicted + 8), Math.floor(height / 2) - 20, Math.floor(2 * predicted - 16), 40);
    expect(Math.max(...inside.data.filter((_, i) => i % 4 < 3))).toBeLessThan(8);

    await setParams(page, { overlayCritical: false });
    expect(await litPixels(page)).toBe(0);
  });

  test('critical curve stays on the formula at other camera distances (12, 60, 160 M)', async ({ page }) => {
    await prepare(page, { starfield: false, disk: false, overlayCritical: true });
    const { height } = await telemetry(page);
    for (const d of [12, 60, 160]) {
      await faceOn(page, d);
      const alpha = Math.asin(((3 * Math.sqrt(3)) / d) * Math.sqrt(1 - 2 / d));
      const predicted = (Math.tan(alpha) * height) / (2 * Math.tan((45 * Math.PI) / 360));
      const measured = await firstLitFromCentre(page);
      console.log(`d=${d}: overlay ${measured}px, formula ${predicted.toFixed(1)}px`);
      expect(Math.abs(measured - predicted)).toBeLessThan(3);
    }
  });
});

test.describe('Milestone 04 — disk size', () => {
  test('the outer-radius slider changes where the disk ends', async ({ page }) => {
    await prepare(page, { starfield: false });
    await faceOn(page, 60);
    // Face-on at 60 M: pixel radius ≈ r · 12.3 px, so r = 17 M is ≈ 210 px from the centre.
    const probe = { x0: 0.5 + 0.17, x1: 0.5 + 0.2, y0: 0.47, y1: 0.53 };
    const widthOf = async () => {
      const { width, height } = await telemetry(page);
      const r = await sampleRegion(page, Math.floor(probe.x0 * width), Math.floor(probe.y0 * height), Math.floor((probe.x1 - probe.x0) * width), Math.floor((probe.y1 - probe.y0) * height));
      let lit = 0;
      for (let i = 0; i < r.data.length; i += 4) if ((r.data[i] ?? 0) + (r.data[i + 1] ?? 0) + (r.data[i + 2] ?? 0) > 24) lit += 1;
      return lit / (r.width * r.height);
    };

    await setParams(page, { diskOuterRadius: 40 });
    const large = await widthOf();
    await setParams(page, { diskOuterRadius: 12 });
    const small = await widthOf();
    console.log(`lit fraction at r≈17 M: outer 40 M → ${large.toFixed(2)}, outer 12 M → ${small.toFixed(2)}`);
    expect(large).toBeGreaterThan(0.8);
    expect(small).toBe(0);
  });

  test('the slider is on the Light & disk tab, shows the radius and is disabled when the disk is off', async ({ page }) => {
    await openObservatory(page);
    await page.getByRole('tab', { name: 'Light & disk' }).click();
    const slider = page.getByRole('slider', { name: 'Disk size' });
    await expect(slider).toBeEnabled();
    await expect(page.getByText('outer edge 30 M')).toBeVisible();
    await slider.press('End');
    await expect(page.getByText('outer edge 40 M')).toBeVisible();
    await page.getByRole('switch', { name: 'Accretion disk' }).click();
    await expect(slider).toBeDisabled();
  });
});

test.describe('Milestone 04 — shareable links', () => {
  const LINK = '#v=1&d=14&p=70&a=40&m=1e7&q=low&l=0&k=1&b=2&t=1.2&o=20&dp=1&g=0&e=1.5&s=0&rr=1&cc=1';

  test('a link restores camera and settings before the first frame, then cleans the address bar', async ({ page }) => {
    const { errors } = collectErrors(page);
    await openObservatory(page, LINK);
    await expect(page.getByTestId('notice')).toContainText('Shared view opened'); // a 3 s toast: check it first
    await settleCamera(page);

    const p = await params(page);
    expect(p).toMatchObject({
      quality: 'low',
      lensing: false,
      disk: true,
      diskBrightness: 2,
      diskTemperature: 1.2,
      diskOuterRadius: 20,
      doppler: 1,
      glow: 0,
      exposure: 1.5,
      starfield: false,
      overlayRings: true,
      overlayCritical: true,
    });
    expect(p.massSolar).toBeCloseTo(1e7, -3);

    const cam = await page.evaluate(() => ({ ...window.__SINGULARITY__!.controller.camera.state }));
    expect(cam.distance).toBeCloseTo(14, 3);
    expect((cam.polar * 180) / Math.PI).toBeCloseTo(70, 3);
    expect((cam.azimuth * 180) / Math.PI).toBeCloseTo(40, 3);

    await expect(page.getByTestId('physics-badge')).toContainText('FLAT · NO LENSING');
    expect(await page.evaluate(() => window.location.hash)).toBe('');
    expect(errors).toEqual([]);
  });

  test('hostile or damaged links are contained: values clamp, junk is ignored, the app still boots', async ({ page }) => {
    const { errors } = collectErrors(page);
    await openObservatory(page, '#v=1&d=-5&p=999&m=1e99&b=1e9&o=NaN&l=maybe&q=ultra9&zz=1&g=<script>alert(1)</script>&__proto__=1');
    await expect(page.getByTestId('notice')).toContainText('invalid value');
    await settleCamera(page);

    const p = await params(page);
    expect(p.massSolar).toBeLessThanOrEqual(1e11);
    expect(p.diskBrightness).toBe(4);
    expect(p.diskOuterRadius).toBe(30); // "NaN" rejected → default kept
    expect(p.lensing).toBe(true); // "maybe" rejected → default kept
    expect(p.quality).toBe('medium'); // unknown preset rejected → default kept
    expect(p.glow).toBeCloseTo(0.35, 6); // markup rejected → default kept

    const cam = await page.evaluate(() => ({ ...window.__SINGULARITY__!.controller.camera.state }));
    expect(cam.distance).toBeCloseTo(3, 9); // clamped to the photon-sphere minimum
    expect(cam.polar).toBeLessThan(Math.PI);

    await expect(page.locator('script', { hasText: 'alert(1)' })).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('an unrelated hash is left alone and does not touch the settings', async ({ page }) => {
    await openObservatory(page, '#section-2');
    expect(await page.evaluate(() => window.location.hash)).toBe('#section-2');
    expect((await params(page)).lensing).toBe(true);
    await expect(page.getByTestId('notice')).toHaveCount(0);
  });

  test('Copy link produces a link that reopens exactly this view in a fresh page', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await prepare(page);
    await setParams(page, { lensing: false, doppler: 0.8, diskOuterRadius: 25, overlayRings: true, starfield: false, exposure: 2 });
    await page.evaluate(() => window.__SINGULARITY__!.controller.setCameraState({ distance: 22, polar: 1.1, azimuth: -0.7, shiftX: 0.2, shiftY: -0.1 }));
    await settleCamera(page);

    await openTools(page);
    await page.getByTestId('copy-link').click();
    await expect(page.getByTestId('notice')).toContainText('Link copied');
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(/#v=1&d=22&p=63\.0\d*&/);
    expect(link.length).toBeLessThan(220);

    const other = await context.newPage();
    const errors = collectErrors(other);
    await other.goto(link.replace('/#', '/?debug#'));
    await expect(other.locator('canvas.bh-canvas')).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
    await settleCamera(other);
    const restored = await params(other);
    expect(restored).toMatchObject({ lensing: false, doppler: 0.8, diskOuterRadius: 25, overlayRings: true, starfield: false, exposure: 2 });
    const cam = await other.evaluate(() => ({ ...window.__SINGULARITY__!.controller.camera.state }));
    expect(cam.distance).toBeCloseTo(22, 2);
    expect(cam.shiftX).toBeCloseTo(0.2, 3);
    expect(cam.shiftY).toBeCloseTo(-0.1, 3);
    expect(errors.errors).toEqual([]);
    await other.close();
  });
});

test.describe('Milestone 04 — save image, reset, hotkeys', () => {
  test('Save image downloads a real, non-blank PNG of the current view without any interface', async ({ page }, testInfo) => {
    await prepare(page);
    await openTools(page);
    const { width, height } = await telemetry(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('save-image').click()]);
    expect(download.suggestedFilename()).toMatch(/^singularity-\d{8}-\d{6}\.png$/);
    const file = testInfo.outputPath('capture.png');
    await download.saveAs(file);
    const bytes = readFileSync(file);
    expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    const stats = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      let lit = 0;
      for (let y = 0; y < c.height; y++) {
        for (let x = 0; x < c.width; x++) {
          const i = (y * c.width + x) * 4;
          if ((data[i] ?? 0) + (data[i + 1] ?? 0) + (data[i + 2] ?? 0) > 24) lit += 1;
        }
      }
      return { w: c.width, h: c.height, lit };
    }, bytes.toString('base64'));
    console.log(`saved image ${stats.w}×${stats.h}, ${stats.lit} lit pixels`);
    expect(stats.w).toBe(width);
    expect(stats.h).toBe(height);
    expect(stats.lit).toBeGreaterThan(5000); // the disk and the stars are in it
    await expect(page.getByTestId('notice')).toContainText('Image saved');
  });

  test('Reset settings restores the default look but keeps the camera and the time scale', async ({ page }) => {
    await prepare(page);
    await setParams(page, { lensing: false, disk: false, doppler: 1, glow: 1.5, diskBrightness: 3, diskOuterRadius: 15, overlayRings: true, overlayCritical: true, starfield: false, exposure: 3, quality: 'ultra' });
    await page.evaluate(() => {
      const st = window.__SINGULARITY__!.store.getState();
      st.setMass(1e9);
      st.setTimeScale(2);
    });
    await page.evaluate(() => window.__SINGULARITY__!.controller.setCameraState({ distance: 17, polar: 1.0, azimuth: 0.5, shiftX: 0, shiftY: 0 }));
    await settleCamera(page);

    await openTools(page);
    await page.getByTestId('reset-settings').click();

    const p = await params(page);
    expect(p).toMatchObject({
      lensing: true,
      disk: true,
      doppler: 0.3,
      glow: 0.35,
      diskBrightness: 1,
      diskOuterRadius: 30,
      overlayRings: false,
      overlayCritical: false,
      starfield: true,
      exposure: 1,
      quality: 'medium',
      timeScale: 2, // kept
    });
    expect(p.massSolar).toBeCloseTo(4.3e6, -4);
    const cam = await page.evaluate(() => ({ ...window.__SINGULARITY__!.controller.camera.state }));
    expect(cam.distance).toBeCloseTo(17, 3); // camera kept
    await expect(page.getByTestId('physics-badge')).toContainText('SCHWARZSCHILD · GEODESIC');
  });

  test('hotkeys L (lensing) and O (overlays) work from the canvas and are ignored while typing', async ({ page }) => {
    await prepare(page);
    await page.locator('canvas.bh-canvas').focus();
    await page.keyboard.press('l');
    await expect(page.getByTestId('physics-badge')).toContainText('FLAT · NO LENSING');
    await page.keyboard.press('l');
    await expect(page.getByTestId('physics-badge')).toContainText('SCHWARZSCHILD · GEODESIC');

    await page.keyboard.press('o');
    expect(await params(page)).toMatchObject({ overlayRings: true, overlayCritical: true });
    await page.keyboard.press('o');
    expect(await params(page)).toMatchObject({ overlayRings: false, overlayCritical: false });

    await page.getByRole('tab', { name: 'Scene' }).click();
    const slider = page.getByRole('slider').first();
    await slider.focus();
    await page.keyboard.press('l'); // keys belong to the focused control (an input), not to the global shortcuts
    await expect(page.getByTestId('physics-badge')).toContainText('SCHWARZSCHILD · GEODESIC');
  });
});
