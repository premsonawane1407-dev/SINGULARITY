import { expect, test, type Page } from '@playwright/test';
import { orbitBasis, orbitPosition, degToRad } from '../../src/camera/orbitMath';
import { viewRayDirection } from '../../src/camera/viewRay';
import { traceRay } from '../../src/physics/geodesics/schwarzschildRay';
import { CRITICAL_IMPACT_PARAMETER } from '../../src/physics/calculations/PhotonSphere';
import { FLUX_PEAK } from '../../src/physics/disk/novikovThorne';
import { collectErrors, openObservatory, sampleRegion, setParams, settleCamera, stopAutoOrbit, telemetry } from './helpers';

/** Milestone 05 — relativistic disk profile, image orders, plasma turbulence. */

type View = { distance: number; polar: number; azimuth: number };
const FOV_DEG = 45;

async function prepare(page: Page, view: View, params: Parameters<typeof setParams>[1] = {}) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openObservatory(page);
  await stopAutoOrbit(page);
  await setParams(page, { glow: 0, starfield: false, hotSpots: false, ...params });
  await page.evaluate((v) => {
    const api = window.__SINGULARITY__!;
    api.store.getState().setPaused(true);
    api.controller.setCameraState({ ...v, shiftX: 0, shiftY: 0 });
  }, view);
  await settleCamera(page);
}

async function frameAt(page: Page, t: number) {
  await page.evaluate((time) => window.__SINGULARITY__!.controller.setSimulationTime(time), t);
  const { width, height } = await telemetry(page);
  const r = await sampleRegion(page, 0, 0, width, height);
  const lum = new Float32Array(width * height);
  for (let i = 0; i < lum.length; i++) lum[i] = (r.data[i * 4] ?? 0) + (r.data[i * 4 + 1] ?? 0) + (r.data[i * 4 + 2] ?? 0);
  return { lum, width, height };
}

/** Pixel position of the disk point (r, azimuth) for a camera looking at the hole through straight rays. */
function projector(view: View, width: number, height: number) {
  const state = { ...view, shiftX: 0, shiftY: 0 };
  const basis = orbitBasis(state);
  const cam = orbitPosition(state);
  const tanHalf = Math.tan(degToRad(FOV_DEG / 2));
  return (r: number, az: number) => {
    const p = { x: r * Math.cos(az), y: 0, z: r * Math.sin(az) };
    const v = { x: p.x - cam.x, y: p.y - cam.y, z: p.z - cam.z };
    const f = v.x * basis.forward.x + v.y * basis.forward.y + v.z * basis.forward.z;
    const rx = (v.x * basis.right.x + v.y * basis.right.y + v.z * basis.right.z) / f;
    const ry = (v.x * basis.up.x + v.y * basis.up.y + v.z * basis.up.z) / f;
    return {
      x: Math.round(((rx / ((width / height) * tanHalf) + 1) / 2) * width - 0.5),
      y: Math.round(((1 - ry / tanHalf) / 2) * height - 0.5),
    };
  };
}

/** Mean luminance on a ring of radius r (face-on, flat rays), and its coefficient of variation around the ring. */
function ringStats(f: { lum: Float32Array; width: number; height: number }, project: ReturnType<typeof projector>, r: number) {
  const N = 720;
  const vals: number[] = [];
  for (let k = 0; k < N; k++) {
    const { x, y } = project(r, (k / N) * 2 * Math.PI);
    vals.push(f.lum[y * f.width + x]!);
  }
  const mean = vals.reduce((s, v) => s + v, 0) / N;
  const variance = vals.reduce((s, v) => s + (v - mean) ** 2, 0) / N;
  return { mean, cv: mean > 0 ? Math.sqrt(variance) / mean : 0 };
}

const FACE_ON: View = { distance: 80, polar: 0.01, azimuth: 0 };
/** Flat rays, no Doppler, no spots, low brightness (the tone mapper stays in its linear range). */
const PLAIN = { lensing: false, doppler: 0, diskBrightness: 0.12, exposure: 1, colorScheme: undefined };

test.describe('relativistic disk profile', () => {
  test('brightest ring: ≈ 9.55 M for Novikov–Thorne, ≈ 8.2 M for the Newtonian limit; the relativistic inner edge is dimmer', async ({ page }) => {
    const errors = collectErrors(page);
    await prepare(page, FACE_ON, { ...PLAIN, turbulence: 0, diskProfile: 'novikov-thorne' });
    const { width, height } = await telemetry(page);
    const project = projector(FACE_ON, width, height);
    const profile = async (t: number) => {
      const f = await frameAt(page, t);
      const radii: number[] = [];
      const lum: number[] = [];
      for (let r = 6.2; r <= 24; r += 0.1) {
        radii.push(r);
        lum.push(ringStats(f, project, r).mean);
      }
      return { radii, lum };
    };
    const peakOf = (p: { radii: number[]; lum: number[] }) => {
      // centroid of the top 3 % band, robust against a flat top
      const max = Math.max(...p.lum);
      let sw = 0;
      let sr = 0;
      p.lum.forEach((v, i) => {
        if (v > 0.97 * max) {
          sw += v;
          sr += v * p.radii[i]!;
        }
      });
      return sr / sw;
    };
    const at = (p: { radii: number[]; lum: number[] }, r: number) => p.lum[Math.round((r - 6.2) / 0.1)]!;

    const nt = await profile(0);
    await setParams(page, { diskProfile: 'newtonian' });
    const nw = await profile(0);

    expect(Math.abs(peakOf(nt) - FLUX_PEAK.radius), `NT peak at ${peakOf(nt).toFixed(2)}`).toBeLessThan(0.6);
    expect(Math.abs(peakOf(nw) - 49 / 6), `Newtonian peak at ${peakOf(nw).toFixed(2)}`).toBeLessThan(0.6);
    expect(peakOf(nt)).toBeGreaterThan(peakOf(nw) + 0.8);
    // inner edge relative to each profile's own peak
    const edgeNt = at(nt, 6.6) / Math.max(...nt.lum);
    const edgeNw = at(nw, 6.6) / Math.max(...nw.lum);
    expect(edgeNt, `edge NT ${edgeNt.toFixed(3)} vs Newtonian ${edgeNw.toFixed(3)}`).toBeLessThan(edgeNw * 0.7);
    expect(errors.errors).toEqual([]);
  });

  test('equal integrated brightness: switching profile changes the shape, not the exposure (±15 %)', async ({ page }) => {
    await prepare(page, FACE_ON, { ...PLAIN, turbulence: 0, diskProfile: 'novikov-thorne' });
    const total = async () => {
      const f = await frameAt(page, 0);
      let s = 0;
      for (let i = 0; i < f.lum.length; i++) s += f.lum[i]!;
      return s;
    };
    const nt = await total();
    await setParams(page, { diskProfile: 'newtonian' });
    const nw = await total();
    expect(nt / nw, `NT ${nt.toExponential(3)} vs Newtonian ${nw.toExponential(3)}`).toBeGreaterThan(0.85);
    expect(nt / nw).toBeLessThan(1.15);
  });
});

test.describe('image orders (higher-order images)', () => {
  const VIEW: View = { distance: 40, polar: 1.3, azimuth: 0 };

  /** For each pixel of a coarse grid: which disk-annulus crossings does the CPU ray have, and is it safe to compare? */
  function cpuPredictions(width: number, height: number) {
    const tanHalfFov = Math.tan(degToRad(FOV_DEG / 2));
    const camera = { ...VIEW, shiftX: 0, shiftY: 0 };
    const camPos = orbitPosition(camera);
    const cells: Array<{ x: number; y: number; orders: number[]; safe: boolean }> = [];
    for (let gy = 0; gy < 60; gy++) {
      for (let gx = 0; gx < 96; gx++) {
        const x = Math.floor(((gx + 0.5) / 96) * width);
        const y = Math.floor(((gy + 0.5) / 60) * height);
        const dir = viewRayDirection(x, y, { width, height, tanHalfFov, camera });
        const res = traceRay({ camPos, dir, diskInner: 6, diskOuter: 30, maxSteps: 4000 });
        const inside = res.crossings.filter((c) => c.inDisk && c.radius > 6.8 && c.radius < 26);
        // leave out rays whose crossing is near the disk edges and rays that graze the photon sphere
        const nearEdge = res.crossings.some((c) => c.inDisk !== (c.radius >= 6.8 && c.radius <= 26) && Math.abs(c.radius - 6) < 0.8 || Math.abs(c.radius - 30) < 4);
        const grazing = Math.abs(res.impactParameter / CRITICAL_IMPACT_PARAMETER - 1) < 0.03;
        const unresolved = res.status === 'unresolved';
        cells.push({ x, y, orders: inside.map((c) => c.index), safe: !nearEdge && !grazing && !unresolved });
      }
    }
    return cells;
  }

  test('GPU "Direct" and "Secondary" show exactly the pixels whose CPU ray crosses the disk with that order (≥ 97 % agree)', async ({ page }) => {
    await prepare(page, VIEW, { turbulence: 0, diskBrightness: 1, exposure: 1 });
    const { width, height } = await telemetry(page);
    const cells = cpuPredictions(width, height);
    for (const [mode, predicate] of [
      ['direct', (o: number[]) => o.includes(0)],
      ['secondary', (o: number[]) => o.includes(1)],
    ] as const) {
      await setParams(page, { imageOrder: mode });
      const f = await frameAt(page, 0);
      let agree = 0;
      let total = 0;
      let predictedLit = 0;
      let recalled = 0; // predicted lit and lit
      let litCells = 0;
      let precise = 0; // lit and predicted lit
      for (const c of cells) {
        if (!c.safe) continue;
        total++;
        const lit = f.lum[c.y * width + c.x]! > 25;
        const want = predicate(c.orders);
        if (want) predictedLit++;
        if (want && lit) recalled++;
        if (lit) litCells++;
        if (lit && want) precise++;
        if (lit === want) agree++;
      }
      expect(predictedLit, `${mode}: the view must actually contain this order`).toBeGreaterThan(40);
      expect(agree / total, `${mode}: ${agree}/${total} agree`).toBeGreaterThan(0.97);
      // The lower arc is only a few percent of the frame, so overall agreement alone proves little:
      // require that nearly every predicted pixel is drawn, and nearly every drawn pixel was predicted.
      expect(recalled / predictedLit, `${mode}: recall ${recalled}/${predictedLit}`).toBeGreaterThan(0.9);
      expect(precise / litCells, `${mode}: precision ${precise}/${litCells}`).toBeGreaterThan(0.9);
    }
  });

  test('"All" is never darker than any single order, and "Ring" (n ≥ 2) is a thin band hugging the critical curve', async ({ page }) => {
    await prepare(page, VIEW, { turbulence: 0, diskBrightness: 1 });
    const { width, height } = await telemetry(page);
    const lit = (f: { lum: Float32Array }, thr: number) => {
      let n = 0;
      for (const v of f.lum) if (v > thr) n++;
      return n;
    };
    const counts: Record<string, number> = {};
    const frames: Record<string, { lum: Float32Array }> = {};
    for (const mode of ['all', 'direct', 'secondary', 'ring'] as const) {
      await setParams(page, { imageOrder: mode });
      frames[mode] = await frameAt(page, 0);
      counts[mode] = lit(frames[mode]!, 25);
    }
    expect(counts['all']).toBeGreaterThanOrEqual(counts['direct']!);
    expect(counts['direct']).toBeGreaterThan(counts['secondary']! * 2); // the lower arc is a small part of the picture
    expect(counts['secondary']).toBeGreaterThan(400);
    // ring: tiny, and every lit pixel lies near the shadow edge (within 6 % of the apparent shadow radius)
    expect(counts['ring']).toBeLessThan(counts['secondary']! * 0.4);
    const shadowPx = (() => {
      const tanHalf = Math.tan(degToRad(FOV_DEG / 2));
      const alpha = Math.asin(((3 * Math.sqrt(3)) / VIEW.distance) * Math.sqrt(1 - 2 / VIEW.distance));
      return (Math.tan(alpha) / tanHalf) * (height / 2);
    })();
    let far = 0;
    let ringLit = 0;
    const ring = frames['ring']!;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (ring.lum[y * width + x]! > 25) {
          ringLit++;
          const rr = Math.hypot(x - width / 2, y - height / 2);
          if (Math.abs(rr / shadowPx - 1) > 0.06) far++;
        }
      }
    }
    expect(ringLit).toBeGreaterThan(20);
    expect(far / ringLit, `${far} of ${ringLit} ring pixels away from the shadow edge`).toBeLessThan(0.05);
  });

  test('with lensing off there is only the direct image', async ({ page }) => {
    await prepare(page, VIEW, { lensing: false, turbulence: 0, diskBrightness: 1 });
    const count = async (mode: 'all' | 'direct' | 'secondary' | 'ring') => {
      await setParams(page, { imageOrder: mode });
      const f = await frameAt(page, 0);
      let n = 0;
      for (const v of f.lum) if (v > 25) n++;
      return n;
    };
    const all = await count('all');
    expect(await count('direct')).toBe(all);
    expect(await count('secondary')).toBe(0);
    expect(await count('ring')).toBe(0);
  });
});

test.describe('plasma turbulence', () => {
  test('strength 0 is smooth around a ring (CV < 2 %), the default has visible structure (CV > 8 %), and 1.5 has more', async ({ page }) => {
    await prepare(page, FACE_ON, { ...PLAIN, diskProfile: 'novikov-thorne' });
    const { width, height } = await telemetry(page);
    const project = projector(FACE_ON, width, height);
    const cv = async (tb: number) => {
      await setParams(page, { turbulence: tb });
      return ringStats(await frameAt(page, 7), project, 11).cv;
    };
    const off = await cv(0);
    const normal = await cv(1);
    const strong = await cv(1.5);
    expect(off).toBeLessThan(0.02);
    expect(normal).toBeGreaterThan(0.08);
    expect(strong).toBeGreaterThan(normal * 1.15);
  });

  test('the texture does not wind itself into ever finer rings: radial structure size is the same at t = 3 s, 60 s, 400 s and 3000 s', async ({ page }) => {
    // Shear alone makes the pattern's radial wavelength shrink without bound (it turns the disk into hair-thin
    // rings). Measured as the mean radial luminance change per 0.1 M relative to the structure's amplitude.
    const view: View = { distance: 40, polar: 0.01, azimuth: 0 };
    await prepare(page, view, { ...PLAIN, diskProfile: 'novikov-thorne', turbulence: 1 });
    const { width, height } = await telemetry(page);
    const project = projector(view, width, height);
    const radialFrequency = async (t: number) => {
      const f = await frameAt(page, t);
      let num = 0;
      let den = 0;
      for (let k = 0; k < 24; k++) {
        const az = (k / 24) * 2 * Math.PI + 0.1;
        const line: number[] = [];
        for (let r = 8; r <= 16; r += 0.1) {
          const { x, y } = project(r, az);
          line.push(f.lum[y * width + x]!);
        }
        const mean = line.reduce((s, v) => s + v, 0) / line.length;
        for (let i = 1; i < line.length; i++) num += Math.abs(line[i]! - line[i - 1]!);
        den += line.reduce((s, v) => s + Math.abs(v - mean), 0);
      }
      return num / den; // dimensionless: change per step / typical deviation (larger = finer radial structure)
    };
    const base = await radialFrequency(3);
    const later: number[] = [];
    for (const t of [60, 400, 3000]) later.push(await radialFrequency(t));
    later.forEach((v, i) => expect(v, `t = ${[60, 400, 3000][i]} s: ${v.toFixed(3)} vs ${base.toFixed(3)} at t = 3 s`).toBeLessThan(base * 1.6));
  });

  test('is continuous in time (no popping when one realisation is replaced by the next)', async ({ page }) => {
    test.setTimeout(240_000); // nine full-frame read-backs at 1440 × 900: ≈ 90 s on the test machine, more when it is busy (the same test also exceeds 90 s at the previous commit)
    await prepare(page, FACE_ON, { ...PLAIN, diskProfile: 'novikov-thorne', turbulence: 1 });
    const { width, height } = await telemetry(page);
    const project = projector(FACE_ON, width, height);
    // The seam is at spin-time 120 s · k (a layer dies and a new one is born); step across it in small increments.
    const spin = 4.6; // DISK_VISUAL_SPIN, speed 1×
    const seamT = 120 / spin;
    const diffs: number[] = [];
    let previous = await frameAt(page, seamT - 0.4);
    for (let i = 1; i <= 8; i++) {
      const f = await frameAt(page, seamT - 0.4 + i * 0.1);
      let d = 0;
      let n = 0;
      for (const r of [9, 12, 16]) {
        for (let k = 0; k < 360; k++) {
          const { x, y } = project(r, (k / 360) * 2 * Math.PI);
          d += Math.abs(f.lum[y * width + x]! - previous.lum[y * width + x]!);
          n++;
        }
      }
      diffs.push(d / n);
      previous = f;
    }
    const typical = diffs.slice(0, 3).reduce((s, v) => s + v, 0) / 3;
    for (const d of diffs) expect(d, `frame-to-frame change ${d.toFixed(2)} vs typical ${typical.toFixed(2)}`).toBeLessThan(typical * 2.2 + 3);
  });
});

test.describe('Milestone 05 controls', () => {
  test('Colour tab: disk model chooser and turbulence slider', async ({ page }) => {
    await openObservatory(page);
    await page.getByRole('tab', { name: 'Colour' }).click();
    const nt = page.getByRole('radio', { name: 'Relativistic' });
    const nw = page.getByRole('radio', { name: 'Newtonian limit' });
    await expect(nt).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('profile-about')).toContainText('Novikov');
    await nw.click();
    expect(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.diskProfile)).toBe('newtonian');
    await expect(page.getByTestId('profile-about')).toContainText('Shakura');
    const slider = page.getByLabel('Plasma turbulence');
    await expect(slider).toHaveAttribute('aria-valuetext', '1.00×');
    await slider.fill('0');
    await expect(slider).toHaveAttribute('aria-valuetext', 'off (smooth)');
    await slider.fill('1');
    expect(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.turbulence)).toBe(1.5);
  });

  test('Tools tab: Show images chooser; explains itself, and says so when lensing is off', async ({ page }) => {
    await openObservatory(page);
    await page.getByRole('tab', { name: 'Tools' }).click();
    for (const [label, mode, snippet] of [['Direct', 'direct', 'n = 0'], ['Secondary', 'secondary', 'lower arc'], ['Ring', 'ring', 'photon ring'], ['All', 'all', 'Everything']] as const) {
      await page.getByRole('radio', { name: label, exact: true }).click();
      expect(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.imageOrder)).toBe(mode);
      await expect(page.getByTestId('image-about')).toContainText(snippet);
    }
    await page.evaluate(() => window.__SINGULARITY__!.store.getState().setLensing(false));
    await expect(page.getByTestId('image-about')).toContainText('only the direct image');
  });

  test('settings survive a shared link and Reset', async ({ page }) => {
    await openObservatory(page, '#v=1&dm=nw&tb=0.4&io=s&k=1');
    const p = await page.evaluate(() => ({ ...window.__SINGULARITY__!.store.getState().params }));
    expect(p.diskProfile).toBe('newtonian');
    expect(p.turbulence).toBeCloseTo(0.4, 6);
    expect(p.imageOrder).toBe('secondary');
    await page.getByRole('tab', { name: 'Tools' }).click();
    await page.getByTestId('reset-settings').click();
    const q = await page.evaluate(() => ({ ...window.__SINGULARITY__!.store.getState().params }));
    expect(q.diskProfile).toBe('novikov-thorne');
    expect(q.turbulence).toBe(1);
    expect(q.imageOrder).toBe('all');
  });
});
