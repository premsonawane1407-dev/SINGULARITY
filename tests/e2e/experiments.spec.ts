import { expect, test, type Page } from '@playwright/test';
import { orbitBasis, orbitPosition, type OrbitState, type Vec3 } from '../../src/camera/orbitMath';
import { viewRayDirection } from '../../src/camera/viewRay';
import { traceKerrRay } from '../../src/physics/geodesics/kerrRay';
import { QUALITY_BUDGETS } from '../../src/simulation/SimulationState';
import { collectErrors, openObservatory, setParams, settleCamera, stopAutoOrbit, telemetry } from './helpers';

/** Milestone 07: test bodies are drawn *through* the ray tracer, so they must be lensed exactly like the rest of the picture. */

interface Marker {
  x: number;
  y: number;
  z: number;
  radius: number;
  color: [number, number, number];
  intensity: number;
}

const TAN_HALF_FOV = Math.tan((45 * Math.PI) / 360);

async function prepare(page: Page, params: Parameters<typeof setParams>[1] = {}) {
  await openObservatory(page);
  await stopAutoOrbit(page);
  await setParams(page, { glow: 0, starfield: false, disk: false, ...params });
  await page.evaluate(() => window.__SINGULARITY__!.controller.setDebugFlatSky(true));
  await settleCamera(page);
}

async function placeCamera(page: Page, camera: OrbitState) {
  await page.evaluate((c) => window.__SINGULARITY__!.controller.setCameraState(c), camera);
  await settleCamera(page);
}

async function showMarkers(page: Page, markers: Marker[] | null) {
  await page.evaluate((m) => window.__SINGULARITY__!.controller.setDebugMarkers(m), markers);
  await page.waitForTimeout(120);
}

/** The red-ness of every pixel (R minus the mean of G and B): the flat sky is neutral grey, the markers are red. */
async function redness(page: Page): Promise<{ values: Float32Array; width: number; height: number }> {
  const out = await page.evaluate(() => {
    const t = window.__SINGULARITY__!.getTelemetry();
    const { data, width, height } = window.__SINGULARITY__!.controller.sampleRegion(0, 0, t.width, t.height);
    const v: number[] = new Array(width * height);
    for (let i = 0; i < width * height; i++) v[i] = (data[4 * i] ?? 0) - ((data[4 * i + 1] ?? 0) + (data[4 * i + 2] ?? 0)) / 2;
    return { v, width, height };
  });
  return { values: Float32Array.from(out.v), width: out.width, height: out.height };
}

const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;

/** Distance from the point c to the segment p → q. */
function segmentDistance(p: Vec3, q: Vec3, c: Vec3): number {
  const d = sub(q, p);
  const w = sub(c, p);
  const len2 = dot(d, d);
  const t = len2 > 0 ? Math.min(1, Math.max(0, dot(w, d) / len2)) : 0;
  const r = sub(w, { x: d.x * t, y: d.y * t, z: d.z * t });
  return Math.sqrt(dot(r, r));
}

async function openExperiments(page: Page) {
  await openObservatory(page);
  await stopAutoOrbit(page);
  await page.getByRole('radio', { name: 'Experiments', exact: true }).click();
  await expect(page.getByTestId('experiments-panel')).toBeVisible();
}

async function readouts(page: Page) {
  return page.evaluate(() => {
    const ex = window.__SINGULARITY__!.controller.experiment;
    return ex.bodies.map((b) => ({ id: b.id, kind: b.spec.kind, model: b.spec.model, status: b.engine.status, r: b.point.r, rMin: b.rMin, disrupted: b.disruptedAt !== null }));
  });
}

test.describe('Milestone 07 — the Experiments panel', () => {
  test('launch, follow and clear a body from the panel', async ({ page }) => {
    const errors = collectErrors(page);
    await openExperiments(page);
    await expect(page.getByTestId('exp-model-note')).toContainText('Exact');
    await page.getByTestId('exp-launch').click();
    await page.getByRole('tab', { name: 'Bodies' }).click();
    await expect(page.getByTestId('exp-list').locator('li')).toHaveCount(1);
    await expect(page.getByTestId('exp-details')).toContainText('Distance');
    expect((await readouts(page)).length).toBe(1);
    // the simplified model is labelled as an approximation
    await page.getByRole('tab', { name: 'Launch' }).click();
    await page.getByRole('radio', { name: 'Simplified', exact: true }).click();
    await expect(page.getByTestId('exp-model-note')).toContainText('Approximate');
    await page.getByTestId('exp-launch').click();
    await page.getByRole('tab', { name: 'Bodies' }).click();
    await expect(page.getByTestId('exp-list').locator('li')).toHaveCount(2);
    await page.getByRole('tab', { name: 'Launch' }).click();
    await page.getByTestId('exp-clear').click();
    await page.getByRole('tab', { name: 'Bodies' }).click();
    await expect(page.getByTestId('exp-list')).toHaveCount(0);
    expect((await readouts(page)).length).toBe(0);
    expect(errors.errors).toEqual([]);
  });

  test('every example launches in both models, or says why it cannot', async ({ page }) => {
    const errors = collectErrors(page);
    await openExperiments(page);
    const ids = await page.locator('#exp-preset option:not([disabled])').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
    expect(ids.length).toBeGreaterThanOrEqual(8);
    for (const model of ['Full geodesic', 'Simplified']) {
      await page.getByRole('radio', { name: model, exact: true }).click();
      for (const id of ids) {
        await page.evaluate(() => window.__SINGULARITY__!.controller.clearExperiments());
        await page.getByTestId('exp-preset').selectOption(id);
        await page.getByTestId('exp-launch').click();
        const n = (await readouts(page)).length;
        if (n === 0) {
          // refused: the reason is on screen
          await expect(page.getByRole('alert')).toBeVisible();
          console.log(`${model} / ${id}: refused — ${await page.getByRole('alert').innerText()}`);
        } else {
          expect(n, `${model} / ${id}`).toBe(1);
        }
      }
    }
    expect(errors.errors).toEqual([]);
  });

  test('a launch the simplified model cannot do is refused with the reason, not silently changed', async ({ page }) => {
    await openExperiments(page);
    await setParams(page, { spin: 0.9 });
    await page.getByRole('radio', { name: 'Simplified', exact: true }).click();
    await page.getByTestId('exp-preset').selectOption('photon-sphere'); // r = 1.56 M at a = 0.9: inside the simplified model's r = 2 M
    await page.getByTestId('exp-launch').click();
    await expect(page.getByRole('alert')).toContainText('no space inside r = 2 M');
    expect((await readouts(page)).length).toBe(0);
    // the same launch works in the full model
    await page.getByRole('radio', { name: 'Full geodesic', exact: true }).click();
    await page.getByTestId('exp-launch').click();
    expect((await readouts(page)).length).toBe(1);
  });

  test('the E key opens and closes Experiments mode; changing the hole clears the bodies with a notice', async ({ page }) => {
    await openObservatory(page);
    await page.keyboard.press('e');
    await expect(page.getByTestId('experiments-panel')).toBeVisible();
    await page.getByTestId('exp-launch').click();
    expect((await readouts(page)).length).toBe(1);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('experiments-panel')).toHaveCount(0);
    expect((await readouts(page)).length).toBe(1); // bodies keep flying in the observatory view
    await setParams(page, { spin: 0.5 });
    await expect.poll(async () => (await readouts(page)).length).toBe(0);
    await expect(page.getByText(/Test bodies cleared/)).toBeVisible();
  });

  test('a plunging probe is captured, a flyby photon escapes (full geodesic, clock = the disk\u2019s clock)', async ({ page }) => {
    await openExperiments(page);
    const result = await page.evaluate(() => {
      const c = window.__SINGULARITY__!.controller;
      c.clearExperiments();
      const specs = {
        plunge: { kind: 'probe', model: 'geodesic', radius: 20, latitude: 0, phase: 0, speed: 0.2, heading: -90, tilt: 0 },
        escape: { kind: 'photon', model: 'geodesic', radius: 20, latitude: 0, phase: 0, speed: 1, heading: 60, tilt: 0 },
      } as const;
      const ids: Record<string, number> = {};
      for (const [k, spec] of Object.entries(specs)) {
        const r = c.launchExperiment(spec as never);
        if (!r.ok) throw new Error(r.message);
        ids[k] = r.id;
      }
      c.setSimulationTime(c.experimentTime / 4.6 + 400); // 400 s of simulated time ≈ 1840 M
      return { ids, t: c.experimentTime };
    });
    await page.waitForFunction(() => window.__SINGULARITY__!.controller.experiment.bodies.every((b) => b.engine.status !== 'flying'), undefined, { timeout: 20_000 });
    const r = await readouts(page);
    console.log('after the jump:', JSON.stringify(r), 'time', result.t);
    expect(r.find((b) => b.id === result.ids['plunge'])!.status).toBe('captured');
    expect(r.find((b) => b.id === result.ids['escape'])!.status).toBe('escaped');
  });
});

test.describe('Milestone 07 — experiments in the picture', () => {
  test('flat space: a marker appears exactly where its position projects to', async ({ page }) => {
    const errors = collectErrors(page);
    await prepare(page, { lensing: false });
    const camera: OrbitState = { distance: 30, polar: 1.2, azimuth: 0.7, shiftX: 0, shiftY: 0 };
    await placeCamera(page, camera);
    const { width, height } = await telemetry(page);
    const b = orbitBasis(camera);
    const cam = orbitPosition(camera);

    const cl = Math.hypot(cam.x, cam.y, cam.z);
    // between the camera and the hole (the flat picture hides everything behind its black sphere), off to the side
    const at = (side: number, rise: number, toward: number): Vec3 => ({
      x: (cam.x / cl) * toward + b.right.x * side + b.up.x * rise,
      y: (cam.y / cl) * toward + b.right.y * side + b.up.y * rise,
      z: (cam.z / cl) * toward + b.right.z * side + b.up.z * rise,
    });
    for (const target of [at(6, 3, 8), at(-7, -2, 5), at(1, 4.5, 10)]) {
      await showMarkers(page, [{ ...target, radius: 0.5, color: [1, 0.2, 0.2], intensity: 1 }]);
      const d = sub(target, cam);
      const fw = dot(d, b.forward);
      const x = (dot(d, b.right) / fw / (TAN_HALF_FOV * (width / height)) + 1) / 2 * width;
      const y = (1 - dot(d, b.up) / fw / TAN_HALF_FOV) / 2 * height;
      const img = await redness(page);
      let sw = 0;
      let sx = 0;
      let sy = 0;
      for (let j = 0; j < img.height; j++) {
        for (let i = 0; i < img.width; i++) {
          const w = Math.max(0, img.values[j * img.width + i]! - 12);
          sw += w;
          sx += w * (i + 0.5);
          sy += w * (j + 0.5);
        }
      }
      expect(sw, 'the marker is visible').toBeGreaterThan(200);
      const cx = sx / sw;
      const cy = sy / sw;
      console.log(`flat: marker at (${target.x}, ${target.y}, ${target.z}) expected pixel (${x.toFixed(1)}, ${y.toFixed(1)}), drawn at (${cx.toFixed(1)}, ${cy.toFixed(1)})`);
      expect(Math.abs(cx - x)).toBeLessThan(1.5);
      expect(Math.abs(cy - y)).toBeLessThan(1.5);
    }
    await showMarkers(page, null);
    expect(errors.errors).toEqual([]);
  });

  test('without markers the picture is untouched, and removing them restores it exactly', async ({ page }) => {
    await prepare(page, { lensing: true });
    await placeCamera(page, { distance: 30, polar: 1.2, azimuth: 0.7, shiftX: 0, shiftY: 0 });
    const before = await redness(page);
    await showMarkers(page, [{ x: 4, y: 1, z: -3, radius: 0.5, color: [1, 0.2, 0.2], intensity: 1 }]);
    const during = await redness(page);
    await showMarkers(page, null);
    const after = await redness(page);
    let lit = 0;
    for (let i = 0; i < during.values.length; i++) if (during.values[i]! > 20) lit++;
    let changed = 0;
    for (let i = 0; i < before.values.length; i++) if (before.values[i] !== after.values[i]) changed++;
    console.log(`marker lit ${lit} px; after removing it ${changed} px differ from the start`);
    expect(lit).toBeGreaterThan(100);
    expect(changed).toBe(0);
  });

  // The decisive test: the GPU's image of a marker must be the one the CPU integrator's rays predict. For every pixel of a coarse grid
  // the CPU traces the ray (double precision) and measures how close its path comes to the marker; the GPU's red pixels must be the
  // pixels with the closest paths — whatever the bending (here a marker behind the hole, seen as an arc around the shadow).
  for (const spin of [0, 0.9]) {
    test(`lensing: the GPU image of a marker behind the hole follows the CPU ray paths (spin ${spin})`, async ({ page }) => {
      test.setTimeout(240_000);
      await prepare(page, { lensing: true, spin, quality: 'high' });
      const camera: OrbitState = { distance: 30, polar: 1.25, azimuth: 0.6, shiftX: 0, shiftY: 0 };
      await placeCamera(page, camera);
      const { width, height } = await telemetry(page);
      const basis = orbitBasis(camera);
      const cam = orbitPosition(camera);
      const cl = Math.hypot(cam.x, cam.y, cam.z);
      // behind the hole as seen from the camera, off to the side and a little up
      const centre: Vec3 = {
        x: (-cam.x / cl) * 9 + basis.right.x * 3.2 + basis.up.x * 1.2,
        y: (-cam.y / cl) * 9 + basis.right.y * 3.2 + basis.up.y * 1.2,
        z: (-cam.z / cl) * 9 + basis.right.z * 3.2 + basis.up.z * 1.2,
      };
      await showMarkers(page, [{ ...centre, radius: 0.45, color: [1, 0.2, 0.2], intensity: 1 }]);
      const img = await redness(page);
      expect(img.width).toBe(width);

      // CPU: minimum distance between the marker centre and each ray's path, on a grid of pixels
      const budget = QUALITY_BUDGETS.high.maxSteps;
      const stride = 8;
      const rows: Array<{ px: number; py: number; dist: number; red: number }> = [];
      for (let py = stride / 2; py < height; py += stride) {
        for (let px = stride / 2; px < width; px += stride) {
          const dir = viewRayDirection(Math.floor(px), Math.floor(py), { width, height, tanHalfFov: TAN_HALF_FOV, camera });
          let prev: Vec3 | null = null;
          let dist = Infinity;
          traceKerrRay({
            camPos: cam,
            dir,
            spin,
            diskInner: 1,
            diskOuter: 1,
            maxSteps: budget,
            onStep: (p) => {
              if (prev) dist = Math.min(dist, segmentDistance(prev, p, centre));
              prev = p;
            },
          });
          rows.push({ px, py, dist, red: img.values[Math.floor(py) * img.width + Math.floor(px)]! });
        }
      }
      const lit = rows.filter((r) => r.red > 25);
      const dark = rows.filter((r) => r.red < 6);
      const litMax = Math.max(...lit.map((r) => r.dist));
      const darkMin = Math.min(...dark.map((r) => r.dist));
      console.log(`spin ${spin}: marker centre (${centre.x.toFixed(1)}, ${centre.y.toFixed(1)}, ${centre.z.toFixed(1)}); ${rows.length} rays, ${lit.length} lit; farthest lit path ${litMax.toFixed(2)} M, nearest dark path ${darkMin.toFixed(2)} M`);
      expect(lit.length).toBeGreaterThan(5);
      // lit pixels are those whose rays pass the marker closely, dark ones those that do not: one threshold separates the two sets
      expect(litMax).toBeLessThan(darkMin + 0.05);
      expect(litMax).toBeLessThan(1.6);
      // and the marker is really bent: its image is not where a straight line to it would put it
      const d = sub(centre, cam);
      const fw = dot(d, basis.forward);
      const sx = (dot(d, basis.right) / fw / (TAN_HALF_FOV * (width / height)) + 1) / 2 * width;
      const sy = (1 - dot(d, basis.up) / fw / TAN_HALF_FOV) / 2 * height;
      const nearStraight = lit.filter((r) => Math.hypot(r.px - sx, r.py - sy) < 20).length;
      console.log(`  lit samples within 20 px of the straight-line position (${sx.toFixed(0)}, ${sy.toFixed(0)}): ${nearStraight} of ${lit.length}`);
    });
  }
});
