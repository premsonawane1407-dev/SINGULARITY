import { expect, type ConsoleMessage, type Page } from '@playwright/test';

export interface Collected {
  errors: string[];
}

/** Collect console errors and uncaught exceptions for the whole page lifetime. */
export function collectErrors(page: Page): Collected {
  const collected: Collected = { errors: [] };
  page.on('pageerror', (e) => collected.errors.push(`pageerror: ${e.message}`));
  page.on('console', (m: ConsoleMessage) => {
    if (m.type() === 'error') collected.errors.push(`console.error: ${m.text()}`);
  });
  return collected;
}

/** Load the app straight into the observatory (debug handle enabled) and wait until the first frame has been drawn. */
export async function openObservatory(page: Page, query = ''): Promise<void> {
  await page.goto(`/?zone=blackhole&debug${query}`);
  await expect(page.locator('canvas.bh-canvas')).toHaveAttribute('data-ready', 'true', { timeout: 75_000 }); // the shader takes ≈ 18 s to compile on the test GPU, longer on a cold start
  await page.waitForFunction(() => window.__SINGULARITY__?.getStatus() === 'running');
}

export async function telemetry(page: Page) {
  return page.evaluate(() => window.__SINGULARITY__!.getTelemetry());
}

/** Read RGBA pixels from a fresh render. Points are in drawing-buffer pixels, origin top-left. */
export async function sample(page: Page, points: Array<{ x: number; y: number }>) {
  return page.evaluate((pts) => window.__SINGULARITY__!.controller.sampleFrame(pts), points);
}

/** Many-pixel analysis happens inside the page in one read-back; never ship pixels one at a time. */
export async function countLit(page: Page, threshold: number) {
  return page.evaluate((t) => window.__SINGULARITY__!.controller.countLitPixels(t), threshold);
}

/** A horizontal strip of pixels (RGBA) read back in a single call. */
export async function sampleRegion(page: Page, x: number, y: number, width: number, height: number) {
  return page.evaluate(([px, py, w, h]) => window.__SINGULARITY__!.controller.sampleRegion(px!, py!, w!, h!), [x, y, width, height] as const);
}

/** Auto-orbit is on by default (the scene drifts when idle); tests that need a still camera switch it off. */
export async function stopAutoOrbit(page: Page): Promise<void> {
  const button = page.getByTestId('auto-orbit');
  if ((await button.getAttribute('aria-pressed')) === 'true') await button.click();
}

/** Live camera state straight from the controller — telemetry is published at ~4 Hz and can lag a flight. */
export async function liveView(page: Page) {
  return page.evaluate(() => ({ camera: { ...window.__SINGULARITY__!.controller.camera.state } }));
}

/** Wait for a camera flight / smoothing to settle. */
export async function settleCamera(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const c = window.__SINGULARITY__!.controller.camera;
    return !c.isFlying && !c.moved;
  }, undefined, { timeout: 20_000 });
}

export interface TestParams {
  lensing?: boolean;
  disk?: boolean;
  glow?: number;
  doppler?: number;
  diskBrightness?: number;
  diskTemperature?: number;
  exposure?: number;
  starfield?: boolean;
  quality?: 'low' | 'medium' | 'high' | 'ultra';
  diskOuterRadius?: number;
  overlayRings?: boolean;
  overlayCritical?: boolean;
  hotSpots?: boolean;
  rotationSpeed?: number;
  turbulence?: number;
  diskProfile?: 'novikov-thorne' | 'newtonian';
  imageOrder?: 'all' | 'direct' | 'secondary' | 'ring';
  spin?: number;
}

/** Set simulation parameters directly through the store (faster and more precise than driving sliders). */
export async function setParams(page: Page, params: TestParams): Promise<void> {
  await page.evaluate((p) => {
    const st = window.__SINGULARITY__!.store.getState();
    if (p.lensing !== undefined) st.setLensing(p.lensing);
    if (p.disk !== undefined) st.setDisk(p.disk);
    if (p.glow !== undefined) st.setGlow(p.glow);
    if (p.doppler !== undefined) st.setDoppler(p.doppler);
    if (p.diskBrightness !== undefined) st.setDiskBrightness(p.diskBrightness);
    if (p.diskTemperature !== undefined) st.setDiskTemperature(p.diskTemperature);
    if (p.exposure !== undefined) st.setExposure(p.exposure);
    if (p.starfield !== undefined) st.setStarfield(p.starfield);
    if (p.quality !== undefined) st.setQuality(p.quality);
    if (p.diskOuterRadius !== undefined) st.setDiskOuterRadius(p.diskOuterRadius);
    if (p.overlayRings !== undefined) st.setOverlayRings(p.overlayRings);
    if (p.overlayCritical !== undefined) st.setOverlayCritical(p.overlayCritical);
    if (p.hotSpots !== undefined) st.setHotSpots(p.hotSpots);
    if (p.rotationSpeed !== undefined) st.setRotationSpeed(p.rotationSpeed);
    if (p.turbulence !== undefined) st.setTurbulence(p.turbulence);
    if (p.diskProfile !== undefined) st.setDiskProfile(p.diskProfile);
    if (p.imageOrder !== undefined) st.setImageOrder(p.imageOrder);
    if (p.spin !== undefined) st.setSpin(p.spin);
  }, params);
}
