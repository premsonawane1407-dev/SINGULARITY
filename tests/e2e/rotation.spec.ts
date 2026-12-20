import { expect, test, type Page } from '@playwright/test';
import { orbitBasis, orbitPosition } from '../../src/camera/orbitMath';
import { AZIMUTH_SENSE, orbitalAngularVelocity } from '../../src/physics/disk/thinDisk';
import { hotSpotsFor } from '../../src/physics/disk/hotSpots';
import { iscoRadius } from '../../src/physics/calculations/Kerr';
import { DISK_VISUAL_SPIN } from '../../src/simulation/SimulationState';
import { collectErrors, openObservatory, sampleRegion, setParams, settleCamera, stopAutoOrbit, telemetry } from './helpers';

/** Rotation made visible: orbiting hot spots, the rotation-speed control, and agreement with the Doppler side. */

type View = { distance: number; polar: number; azimuth: number };

async function prepare(page: Page, view: View, params: Parameters<typeof setParams>[1] = {}) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openObservatory(page);
  await stopAutoOrbit(page);
  await setParams(page, { glow: 0, starfield: false, ...params });
  await page.evaluate((v) => {
    const api = window.__SINGULARITY__!;
    api.store.getState().setPaused(true);
    api.controller.setCameraState({ ...v, shiftX: 0, shiftY: 0 });
  }, view);
  await settleCamera(page);
}

/** Luminance image (row-major) of the whole frame rendered at simulation time t. */
async function frameAt(page: Page, t: number): Promise<{ lum: Float32Array; width: number; height: number }> {
  await page.evaluate((time) => window.__SINGULARITY__!.controller.setSimulationTime(time), t);
  const { width, height } = await telemetry(page);
  const r = await sampleRegion(page, 0, 0, width, height);
  const lum = new Float32Array(width * height);
  for (let i = 0; i < lum.length; i++) lum[i] = (r.data[i * 4] ?? 0) + (r.data[i * 4 + 1] ?? 0) + (r.data[i * 4 + 2] ?? 0);
  return { lum, width, height };
}

function meanLuminance(f: { lum: Float32Array; width: number; height: number }, x0: number, x1: number, y0: number, y1: number): number {
  let s = 0;
  let n = 0;
  for (let y = Math.floor(y0 * f.height); y < Math.floor(y1 * f.height); y++) {
    for (let x = Math.floor(x0 * f.width); x < Math.floor(x1 * f.width); x++) {
      s += f.lum[y * f.width + x]!;
      n++;
    }
  }
  return s / n;
}

function sumAbsDiff(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i]! - b[i]!);
  return s;
}

/** Column profile of the image rows [y0, y1). */
function columns(f: { lum: Float32Array; width: number }, y0: number, y1: number): Float64Array {
  const out = new Float64Array(f.width);
  for (let y = y0; y < y1; y++) for (let x = 0; x < f.width; x++) out[x]! += f.lum[y * f.width + x]!;
  return out;
}

/** Shift s (pixels) that best maps profile a onto b: b[x + s] ≈ a[x]. Positive = moved right. */
function bestShift(a: Float64Array, b: Float64Array, range: number): number {
  let best = 0;
  let bestScore = -Infinity;
  for (let s = -range; s <= range; s++) {
    let score = 0;
    for (let x = range; x < a.length - range; x++) score += a[x]! * b[x + s]!;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}

test.describe('orbiting hot spots', () => {
  test('are drawn, and the toggle removes them (default on)', async ({ page }) => {
    const errors = collectErrors(page);
    await prepare(page, { distance: 60, polar: 1.05, azimuth: 0 });
    expect(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.hotSpots)).toBe(true);
    const on = await frameAt(page, 2);
    await setParams(page, { hotSpots: false });
    const off = await frameAt(page, 2);
    const changed = sumAbsDiff(on.lum, off.lum);
    expect(changed, 'spots change the picture').toBeGreaterThan(20_000);
    // a spot only adds light
    let negative = 0;
    for (let i = 0; i < on.lum.length; i++) if (on.lum[i]! < off.lum[i]! - 1) negative++;
    expect(negative).toBe(0);
    expect(errors.errors).toEqual([]);
  });

  test('move with simulation time; frozen when the clock is stopped or the speed is 0; speed scales the motion', async ({ page }) => {
    await prepare(page, { distance: 60, polar: 1.05, azimuth: 0 });
    const a = await frameAt(page, 1);
    const again = await frameAt(page, 1);
    expect(sumAbsDiff(a.lum, again.lum), 'same instant renders the same picture').toBe(0);

    const later = await frameAt(page, 4);
    const moved = sumAbsDiff(a.lum, later.lum);
    expect(moved).toBeGreaterThan(20_000);

    await setParams(page, { rotationSpeed: 0 });
    const f1 = await frameAt(page, 1);
    const f2 = await frameAt(page, 40);
    expect(sumAbsDiff(f1.lum, f2.lum), 'speed 0 freezes the disk').toBe(0);

    // twice the speed over half the time looks the same
    await setParams(page, { rotationSpeed: 1 });
    const x1 = await frameAt(page, 4);
    await setParams(page, { rotationSpeed: 2 });
    const x2 = await frameAt(page, 2);
    expect(sumAbsDiff(x1.lum, x2.lum) / sumAbsDiff(a.lum, later.lum)).toBeLessThan(0.01);
  });

  test('paused simulation: nothing moves on screen even after real time passes', async ({ page }) => {
    await prepare(page, { distance: 60, polar: 1.05, azimuth: 0 });
    const before = await frameAt(page, 3);
    await page.waitForTimeout(600);
    const { width, height } = await telemetry(page);
    const r = await sampleRegion(page, 0, 0, width, height);
    let diff = 0;
    for (let i = 0; i < before.lum.length; i++) diff += Math.abs((r.data[i * 4] ?? 0) + (r.data[i * 4 + 1] ?? 0) + (r.data[i * 4 + 2] ?? 0) - before.lum[i]!);
    expect(diff).toBe(0);
  });

  test('turn the way the Doppler shift says: gas in front moves from the bright (approaching) side to the dim (receding) side', async ({ page }) => {
    // 1) Which side is approaching? The physical frequency shift (full Doppler, lensed picture) makes it the bright one.
    await prepare(page, { distance: 60, polar: 1.05, azimuth: 0 }, { lensing: true, doppler: 1, hotSpots: false, diskOuterRadius: 30 });
    const f = await frameAt(page, 0);
    const left = meanLuminance(f, 0.30, 0.42, 0.40, 0.60);
    const right = meanLuminance(f, 0.58, 0.70, 0.40, 0.60);
    expect(Math.abs(left - right), 'the two sides differ clearly').toBeGreaterThan(60);
    const approachingIsLeft = left > right;

    // 2) Flat rays: the disk is a plain ellipse, so the front half is the lower half of the picture.
    await setParams(page, { lensing: false, doppler: 0 });

    // Isolate the spots: (spots on) − (spots off) at the same instant, then follow them across the front half.
    const signal = async (t: number) => {
      await setParams(page, { hotSpots: true });
      const on = await frameAt(page, t);
      await setParams(page, { hotSpots: false });
      const off = await frameAt(page, t);
      const d = new Float32Array(on.lum.length);
      for (let i = 0; i < d.length; i++) d[i] = Math.max(0, on.lum[i]! - off.lum[i]!);
      return { lum: d, width: on.width, height: on.height };
    };
    const s0 = await signal(0);
    const s1 = await signal(0.5);
    const shift = bestShift(columns(s0, Math.floor(s0.height * 0.58), s0.height), columns(s1, Math.floor(s1.height * 0.58), s1.height), 60);
    expect(Math.abs(shift), 'the spots in front visibly move').toBeGreaterThanOrEqual(3);
    // The front of a circulating disk moves from the approaching side toward the receding side.
    expect(shift > 0, `front-half shift ${shift}px, approaching side is ${approachingIsLeft ? 'left' : 'right'}`).toBe(approachingIsLeft);
  });

  test('the noise texture turns the same way as the spots (not against the Doppler shift)', async ({ page }) => {
    // Face-on view, flat space: pixel (x, y) ↔ disk point (r, φ) is plain geometry, so the texture's azimuthal drift can be measured.
    const view = { distance: 80, polar: 0.01, azimuth: 0 };
    await prepare(page, view, { lensing: false, doppler: 0, hotSpots: false, diskOuterRadius: 30 });
    const radius = 11;
    const basis = orbitBasis({ ...view, shiftX: 0, shiftY: 0 });
    const cam = orbitPosition({ ...view, shiftX: 0, shiftY: 0 });
    const { width, height } = await telemetry(page);
    const tanHalf = Math.tan((45 / 2) * (Math.PI / 180));
    const pixelOf = (az: number) => {
      const p = { x: radius * Math.cos(az), y: 0, z: radius * Math.sin(az) };
      const v = { x: p.x - cam.x, y: p.y - cam.y, z: p.z - cam.z };
      const f = v.x * basis.forward.x + v.y * basis.forward.y + v.z * basis.forward.z;
      const rx = (v.x * basis.right.x + v.y * basis.right.y + v.z * basis.right.z) / f;
      const ry = (v.x * basis.up.x + v.y * basis.up.y + v.z * basis.up.z) / f;
      const ndcX = rx / ((width / height) * tanHalf);
      const ndcY = ry / tanHalf;
      return { x: Math.round(((ndcX + 1) / 2) * width - 0.5), y: Math.round(((1 - ndcY) / 2) * height - 0.5) };
    };
    const N = 720;
    const ringAt = async (t: number) => {
      const fr = await frameAt(page, t);
      const out = new Float64Array(N);
      for (let k = 0; k < N; k++) {
        const { x, y } = pixelOf((k / N) * 2 * Math.PI);
        out[k] = fr.lum[y * fr.width + x]!;
      }
      return out;
    };
    const t0 = 0;
    const t1 = 1.2;
    const A = await ringAt(t0);
    const B = await ringAt(t1);
    const mean = (v: Float64Array) => v.reduce((s, x) => s + x, 0) / v.length;
    const ma = mean(A);
    const mb = mean(B);
    let best = 0;
    let bestScore = -Infinity;
    for (let s = -60; s <= 60; s++) {
      let score = 0;
      for (let k = 0; k < N; k++) score += (A[k]! - ma) * (B[(k + s + N) % N]! - mb);
      if (score > bestScore) {
        bestScore = score;
        best = s;
      }
    }
    const expectedAzimuthShift = AZIMUTH_SENSE * orbitalAngularVelocity(radius) * DISK_VISUAL_SPIN * (t1 - t0); // radians
    const expectedSamples = (expectedAzimuthShift / (2 * Math.PI)) * N;
    // pixel(az) is sampled at increasing azimuth, so a pattern that moves to smaller azimuth shifts to negative k.
    expect(Math.sign(best), `ring pattern shifted ${best} samples, expected about ${expectedSamples.toFixed(1)}`).toBe(Math.sign(expectedSamples));
    expect(Math.abs(best - expectedSamples)).toBeLessThanOrEqual(6);
  });

  // The orbital angular velocity of the gas is 1/(r^(3/2) + a): the spot must sit where the model puts it for any spin.
  for (const holeSpin of [0, 0.9, -0.9]) {
  test(`every spot lies on a circle that the model says it does (CPU twin vs picture): inner spot position matches (spin ${holeSpin})`, async ({ page }) => {
    // Face-on, lensing off: find the brightest point of the spot signal near the innermost spot's predicted position.
    const view = { distance: 80, polar: 0.01, azimuth: 0 };
    await prepare(page, view, { lensing: false, doppler: 0, diskOuterRadius: 30, spin: holeSpin });
    const t = 200; // long enough that ignoring the hole's spin in Ω = 1/(r^(3/2) + a) would put the spot a clear distance away
    await setParams(page, { hotSpots: true });
    const on = await frameAt(page, t);
    await setParams(page, { hotSpots: false });
    const off = await frameAt(page, t);
    // the innermost spot that lies outside the black disc of the flat comparison picture (r > 6.5 M)
    const spot = hotSpotsFor(iscoRadius(holeSpin)).find((q) => q.radius > 6.5)!;
    const az = spot.azimuth0 + AZIMUTH_SENSE * orbitalAngularVelocity(spot.radius, holeSpin) * DISK_VISUAL_SPIN * t;
    const basis = orbitBasis({ ...view, shiftX: 0, shiftY: 0 });
    const cam = orbitPosition({ ...view, shiftX: 0, shiftY: 0 });
    const tanHalf = Math.tan((45 / 2) * (Math.PI / 180));
    const project = (p: { x: number; y: number; z: number }) => {
      const v = { x: p.x - cam.x, y: p.y - cam.y, z: p.z - cam.z };
      const f = v.x * basis.forward.x + v.y * basis.forward.y + v.z * basis.forward.z;
      const rx = (v.x * basis.right.x + v.y * basis.right.y + v.z * basis.right.z) / f;
      const ry = (v.x * basis.up.x + v.y * basis.up.y + v.z * basis.up.z) / f;
      return { x: ((rx / ((on.width / on.height) * tanHalf) + 1) / 2) * on.width, y: ((1 - ry / tanHalf) / 2) * on.height };
    };
    const predicted = project({ x: spot.radius * Math.cos(az), y: 0, z: spot.radius * Math.sin(az) });
    // centroid of the added light within 40 px of the prediction
    let sx = 0;
    let sy = 0;
    let sw = 0;
    for (let y = Math.max(0, Math.floor(predicted.y) - 40); y < Math.min(on.height, Math.floor(predicted.y) + 40); y++) {
      for (let x = Math.max(0, Math.floor(predicted.x) - 40); x < Math.min(on.width, Math.floor(predicted.x) + 40); x++) {
        const w = Math.max(0, on.lum[y * on.width + x]! - off.lum[y * on.width + x]!);
        sx += w * x;
        sy += w * y;
        sw += w;
      }
    }
    expect(sw, 'the spot added light near the predicted place').toBeGreaterThan(2000);
    expect(Math.hypot(sx / sw - predicted.x, sy / sw - predicted.y)).toBeLessThan(14);
  });
  }
});

test.describe('rotation controls', () => {
  test('the hot-spot toggle and rotation-speed slider work and respect their limits', async ({ page }) => {
    await openObservatory(page);
    await stopAutoOrbit(page);
    await page.getByRole('tab', { name: 'Scene' }).click(); // the Disk motion section
    const toggle = page.getByRole('switch', { name: 'Orbiting hot spots' });
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await toggle.click();
    expect(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.hotSpots)).toBe(false);
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await toggle.click();
    expect(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.hotSpots)).toBe(true);

    const slider = page.getByLabel('Rotation speed');
    await expect(slider).toHaveAttribute('aria-valuetext', '1.00×');
    await slider.fill('0');
    expect(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.rotationSpeed)).toBe(0);
    await expect(slider).toHaveAttribute('aria-valuetext', 'frozen');
    await slider.fill('1');
    expect(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.rotationSpeed)).toBe(4);
    await expect(slider).toHaveAttribute('aria-valuetext', '4.00×');
    await page.evaluate(() => window.__SINGULARITY__!.store.getState().setRotationSpeed(99));
    expect(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.rotationSpeed)).toBe(4);
  });

  test('both survive a shared link and Reset settings', async ({ page }) => {
    await openObservatory(page, '#v=1&hs=0&rs=2.5&k=1');
    const p = await page.evaluate(() => ({ ...window.__SINGULARITY__!.store.getState().params }));
    expect(p.hotSpots).toBe(false);
    expect(p.rotationSpeed).toBeCloseTo(2.5, 6);
    await page.getByRole('tab', { name: 'Tools' }).click();
    await page.getByTestId('reset-settings').click();
    const q = await page.evaluate(() => ({ ...window.__SINGULARITY__!.store.getState().params }));
    expect(q.hotSpots).toBe(true);
    expect(q.rotationSpeed).toBe(1);
  });

  test('the Physics panel states the real orbital period', async ({ page }) => {
    await openObservatory(page);
    await page.getByRole('radio', { name: 'Physics', exact: true }).click();
    await page.getByRole('tab', { name: 'Scales' }).click();
    const text = await page.getByTestId('orbital-period').innerText();
    expect(text).toMatch(/ISCO takes 32\.\d min/);
    expect(text).toMatch(/visual speed, not real time/);
  });
});
