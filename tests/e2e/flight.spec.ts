import { expect, test, type Page } from '@playwright/test';
import { orbitPosition } from '../../src/camera/orbitMath';
import { viewRayDirection, zamoRayDirection } from '../../src/camera/viewRay';
import { iscoRadius, zamoFrame } from '../../src/physics/calculations/Kerr';
import { kerrInitialState, kerrObserver, traceKerrRay } from '../../src/physics/geodesics/kerrRay';
import { pilotDopplerFactor } from '../../src/physics/flight/observer';
import { QUALITY_BUDGETS } from '../../src/simulation/SimulationState';
import { collectErrors, openObservatory, setParams } from './helpers';

/**
 * Milestone 08: the first-person game. The pilot is a moving observer: the picture is the one the ZAMO at the ship's position would
 * see, with every view direction aberrated by the ship's velocity and every frequency shifted by the Doppler factor. These tests
 * compare what the GPU draws with the float64 tracer + the (separately unit-tested) boost, then exercise the game itself.
 */

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 390, height: 844 },
];

async function openFly(page: Page, mission: string) {
  await openObservatory(page);
  await page.getByRole('radio', { name: 'Fly', exact: true }).click();
  await expect(page.getByTestId('flight-menu')).toBeVisible();
  await page.getByTestId(`flight-choice-${mission}`).click();
  await page.getByTestId('flight-start').click();
  await expect(page.getByTestId('flight-hud')).toBeVisible();
}

const flight = (page: Page) =>
  page.evaluate(() => {
    const ship = window.__SINGULARITY__!.controller.flight.ship;
    return ship ? { r: ship.r, speed: ship.speed, fuel: ship.fuelFraction, status: ship.status, tau: ship.tau, t: ship.t } : null;
  });

const decode = (px: number[]) => ((px[0] ?? 0) + (px[1] ?? 0) / 255) / 255;

/** Kerr gas on a circular equatorial orbit: u^t and Ω (the shader's formulas). */
function gasUt(r: number, a: number) {
  const r15 = r * Math.sqrt(r);
  return (r15 + a) / (Math.sqrt(Math.sqrt(r * r * r)) * Math.sqrt(r15 - 3 * Math.sqrt(r) + 2 * a));
}

test.describe('Milestone 08 — the moving observer', () => {
  test('GPU picture of a moving pilot = the float64 tracer + the Lorentz boost (aberration and Doppler)', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = collectErrors(page);
    await openFly(page, 'free');
    const setup = await page.evaluate(() => {
      const c = window.__SINGULARITY__!.controller;
      const st = window.__SINGULARITY__!.store.getState();
      // r = 16, a little above the disk plane, moving at 0.6 c sideways; looking at the hole
      const position = { x: 0, y: 3, z: 15.7 };
      const n = Math.hypot(position.x, position.y, position.z);
      c.flight.placeShip(position, { x: 0.6, y: 0, z: 0 }, { x: -position.x / n, y: -position.y / n, z: -position.z / n });
      return { spin: st.params.spin, outer: st.params.diskOuterRadius };
    });
    await page.waitForTimeout(200);
    await page.evaluate(() => window.__SINGULARITY__!.store.getState().setPaused(true)); // freeze the ship: the three debug reads must see one picture
    await page.waitForTimeout(150);
    const points: Array<{ x: number; y: number }> = [];
    const { width, height } = await page.evaluate(() => window.__SINGULARITY__!.getTelemetry());
    for (let y = 40; y < height - 40; y += 40) for (let x = 40; x < width - 40; x += 40) points.push({ x, y });
    const [radius, azimuth, gShift] = await page.evaluate((p) => {
      const c = window.__SINGULARITY__!.controller;
      return [c.sampleDebug(3, p), c.sampleDebug(5, p), c.sampleDebug(6, p)] as const;
    }, points);
    const pilot = radius.pilot;
    expect(pilot, 'the debug frame is the pilot\u2019s').not.toBeNull();
    expect(Math.hypot(pilot!.beta.x, pilot!.beta.y, pilot!.beta.z)).toBeCloseTo(0.6, 3);

    const camPos = orbitPosition(radius.camera);
    const obs = kerrObserver(camPos);
    const cam = zamoFrame(obs.r, obs.mu, setup.spin, obs.sinTheta * obs.sinTheta);
    const isco = iscoRadius(setup.spin);
    const inputs = { width: radius.width, height: radius.height, tanHalfFov: Math.tan(radius.fovY / 2), camera: radius.camera, pilot: pilot! };
    const plain = { ...inputs, pilot: null };
    let compared = 0;
    let worstRadius = 0;
    let worstAzimuth = 0;
    let worstG = 0;
    let hitMismatch = 0;
    let unboostedWrong = 0;
    let dMin = Infinity;
    let dMax = 0;
    points.forEach((p, k) => {
      const dir = zamoRayDirection(p.x, p.y, inputs);
      const cpu = traceKerrRay({ camPos, dir, spin: setup.spin, diskInner: isco, diskOuter: setup.outer, maxSteps: QUALITY_BUDGETS.medium.maxSteps });
      if (cpu.winding > 3.5) return;
      const first = cpu.crossings.find((c) => c.inDisk);
      if (cpu.crossings.some((c) => Math.abs(c.radius - isco) < 0.25 || Math.abs(c.radius - setup.outer) < 0.25)) return;
      const h = radius.pixels[k]!;
      const gpuHit = (h[2] ?? 0) > 200;
      if (gpuHit !== (first !== undefined)) hitMismatch += 1;
      // what a pilot who did NOT aberrate the view would have predicted (the test must be able to tell)
      const naive = traceKerrRay({ camPos, dir: viewRayDirection(p.x, p.y, plain), spin: setup.spin, diskInner: isco, diskOuter: setup.outer, maxSteps: QUALITY_BUDGETS.medium.maxSteps });
      const naiveFirst = naive.crossings.find((c) => c.inDisk);
      if ((naiveFirst === undefined) !== (first === undefined) || (naiveFirst && first && Math.abs(naiveFirst.radius - first.radius) > 0.3)) unboostedWrong += 1;
      if (!first || !gpuHit) return;
      const dAz = Math.abs(((decode(azimuth.pixels[k]!) * 2 * Math.PI - first.azimuth + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
      worstAzimuth = Math.max(worstAzimuth, dAz);
      worstRadius = Math.max(worstRadius, Math.abs(decode(h) * 128 - first.radius));
      // the frequency shift: the ZAMO's g for that ray × the pilot's Doppler factor
      const init = kerrInitialState(obs, dir, setup.spin);
      const D = pilotDopplerFactor(viewRayDirection(p.x, p.y, inputs), pilot!.beta);
      dMin = Math.min(dMin, D);
      dMax = Math.max(dMax, D);
      const omegaGas = 1 / (first.radius * Math.sqrt(first.radius) + setup.spin);
      const g = (D * (1 - cam.omega * init.lambda)) / cam.alpha / (gasUt(first.radius, setup.spin) * (1 - omegaGas * init.lambda));
      const gGpu = decode(gShift.pixels[k]!) * 8;
      if ((gShift.pixels[k]![2] ?? 0) > 200) worstG = Math.max(worstG, Math.abs(gGpu / g - 1));
      compared += 1;
    });
    console.log(
      `pilot at 0.6 c: ${compared} disk rays compared; worst radius ${worstRadius.toExponential(2)} M, azimuth ${((worstAzimuth * 180) / Math.PI).toFixed(3)}°, g ${worstG.toExponential(2)} (relative); D from ${dMin.toFixed(2)} to ${dMax.toFixed(2)}; hit mismatches ${hitMismatch}; an un-aberrated prediction is wrong for ${unboostedWrong}/${points.length} pixels`,
    );
    expect(compared).toBeGreaterThan(60);
    expect(hitMismatch).toBeLessThanOrEqual(1);
    expect(worstRadius).toBeLessThan(0.08);
    expect(worstAzimuth).toBeLessThan((0.7 * Math.PI) / 180);
    expect(worstG).toBeLessThan(0.03);
    expect(dMax / dMin, 'the Doppler factor varies strongly across the picture (a real test)').toBeGreaterThan(2.2);
    expect(unboostedWrong, 'aberration changes what is seen (the test can tell)').toBeGreaterThan(points.length * 0.1);
    expect(errors.errors).toEqual([]);
  });
});

test.describe('Milestone 08 — flying', () => {
  test('missions: menu, start, thrust costs fuel, the horizon ends the run, retry, exit restores the hole', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = collectErrors(page);
    await openObservatory(page);
    const before = await page.evaluate(() => {
      const st = window.__SINGULARITY__!.store.getState();
      return { spin: st.params.spin, mass: st.params.massSolar };
    });
    await page.getByRole('radio', { name: 'Fly', exact: true }).click();
    await expect(page.getByTestId('flight-menu')).toBeVisible();
    await expect(page.locator('[data-testid^="flight-choice-"]')).toHaveCount(6); // the tour + five missions
    await page.getByTestId('flight-choice-free').click();
    await page.getByTestId('flight-start').click();
    await expect(page.getByTestId('flight-hud')).toBeVisible();
    await expect(page.locator('.topbar')).toHaveCount(0); // the cockpit replaces the observatory chrome
    await expect(page.getByTestId('flight-instruments')).toBeVisible();
    await expect(page.getByTestId('flight-r')).toContainText('30.0 M');

    // two ways to fly: from the pilot's seat (the default for a mission) or from a camera behind the shuttle; V switches
    await expect(page.getByTestId('flight-view')).toHaveText('Chase view');
    await page.keyboard.press('v');
    await expect(page.getByTestId('flight-view')).toHaveText('Cockpit view');
    await expect(page.locator('.fl-hud.view-chase')).toHaveCount(1);
    await expect(page.getByTestId('flight-instruments')).toBeVisible();
    expect((await page.getByTestId('flight-instruments').boundingBox())!.width).toBeGreaterThan(300); // floating on the glass in the chase view
    await page.getByTestId('flight-view').click();
    await expect(page.locator('.fl-hud.view-cockpit')).toHaveCount(1);

    // thrust: W burns fuel and changes the speed
    const f0 = (await flight(page))!;
    await page.evaluate(() => window.__SINGULARITY__!.controller.flight.setKey('KeyW', true));
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.__SINGULARITY__!.controller.flight.setKey('KeyW', false));
    const f1 = (await flight(page))!;
    expect(f1.fuel).toBeLessThan(f0.fuel - 0.01);
    expect(f1.speed).toBeGreaterThan(f0.speed + 0.01);
    await expect.poll(async () => Number(await page.getByRole('meter', { name: 'Fuel' }).getAttribute('aria-valuenow'))).toBeLessThan(100);

    // the horizon: fall straight in from 3 M and the run ends with a result
    await page.evaluate(() => {
      const c = window.__SINGULARITY__!.controller;
      c.flight.placeShip({ x: 3, y: 0.1, z: 0 }, { x: -0.3, y: 0, z: 0 });
    });
    await expect(page.getByTestId('flight-result')).toBeVisible({ timeout: 30_000 });
    expect((await flight(page))!.status).toBe('horizon');
    await page.getByTestId('flight-retry').click();
    await expect(page.getByTestId('flight-result')).toHaveCount(0);
    await expect.poll(async () => (await flight(page))!.r).toBeGreaterThan(25);

    // Escape goes back to the menu, then to the observatory; the hole is the one the user had
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('flight-menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('radio', { name: 'Observatory', exact: true })).toHaveAttribute('aria-checked', 'true');
    const after = await page.evaluate(() => {
      const st = window.__SINGULARITY__!.store.getState();
      return { spin: st.params.spin, mass: st.params.massSolar };
    });
    expect(after).toEqual(before);
    expect(errors.errors).toEqual([]);
  });

  test('the cockpit and the shuttle are drawn over the picture, only while flying', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = collectErrors(page);
    await openFly(page, 'free');
    await setParams(page, { starfield: false, disk: false, glow: 0 }); // a black sky: whatever is lit is the ship
    await page.waitForTimeout(300);
    const lit = (box: { x0: number; y0: number; x1: number; y1: number }) =>
      page.evaluate((b) => window.__SINGULARITY__!.controller.countPixelsIn(b, 'lit').count, box);
    const dash = { x0: 0.05, y0: 0.6, x1: 0.95, y1: 1 };
    const middle = { x0: 0.2, y0: 0.4, x1: 0.8, y1: 0.95 };
    // cockpit: the three screens, the roof and the struts light up the lower part and the edges
    const cockpitLit = await lit(dash);
    expect(cockpitLit, 'the dashboard screens').toBeGreaterThan(2500);
    // chase: the dashboard is gone, the shuttle (hull, light strips, engines) is in the middle of the picture
    await page.keyboard.press('v');
    await expect(page.locator('.fl-hud.view-chase')).toHaveCount(1);
    await page.waitForTimeout(300);
    const shuttleLit = await lit(middle);
    expect(shuttleLit, 'the shuttle seen from behind').toBeGreaterThan(400);
    expect(await lit(dash), 'no dashboard in the chase view').toBeLessThan(cockpitLit / 2);
    // leaving Fly mode removes the ship and the picture is the black sky again
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('radio', { name: 'Observatory', exact: true })).toHaveAttribute('aria-checked', 'true');
    await setParams(page, { starfield: false, disk: false, glow: 0 });
    await page.waitForTimeout(300);
    expect(await lit({ x0: 0, y0: 0.3, x1: 1, y1: 1 }), 'nothing of the ship outside Fly mode').toBeLessThan(60);
    expect(errors.errors).toEqual([]);
  });

  test('the descent: a cinematic tour with captions that hands over the controls on request', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = collectErrors(page);
    await openObservatory(page);
    await page.getByRole('radio', { name: 'Fly', exact: true }).click();
    await page.getByTestId('flight-choice-tour').click();
    await page.getByTestId('flight-start').click();
    await expect(page.getByTestId('flight-view')).toHaveText('Cockpit view'); // the tour opens in the chase view: the shuttle is the star
    await expect(page.getByTestId('flight-caption')).toContainText('falling', { timeout: 15_000 });
    await expect(page.locator('.fl-hud.is-cinema')).toHaveCount(1);
    await expect(page.getByTestId('flight-take')).toBeVisible();
    const r0 = (await flight(page))!.r;
    await page.waitForTimeout(2500);
    expect((await flight(page))!.r, 'the ship falls on its own').toBeLessThan(r0);
    await page.getByTestId('flight-take').click();
    await expect(page.getByTestId('flight-take')).toHaveCount(0);
    await expect(page.locator('.fl-hud.is-cinema')).toHaveCount(0);
    expect(errors.errors).toEqual([]);
  });

  test('the cockpit and menu fit every screen: nothing scrolls, nothing leaves the screen, no green', async ({ page }) => {
    test.setTimeout(150_000);
    await openObservatory(page);
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      await page.getByRole('radio', { name: 'Fly', exact: true }).click().catch(() => undefined);
      for (const stage of ['menu', 'hud', 'chase', 'result'] as const) {
        if (stage === 'hud') {
          await page.getByTestId('flight-choice-dive').click();
          await page.getByTestId('flight-start').click();
          await expect(page.getByTestId('flight-hud')).toBeVisible();
          await page.getByTestId('flight-hint').click();
          await page.waitForTimeout(300);
        }
        if (stage === 'chase') {
          await page.keyboard.press('v'); // the floating instrument cluster instead of the dashboard
          await expect(page.locator('.fl-hud.view-chase')).toHaveCount(1);
          await page.waitForTimeout(300);
        }
        if (stage === 'result') {
          await page.evaluate(() => window.__SINGULARITY__!.controller.flight.placeShip({ x: 3, y: 0.1, z: 0 }, { x: -0.3, y: 0, z: 0 }));
          await expect(page.getByTestId('flight-result')).toBeVisible({ timeout: 30_000 });
        }
        const audit = await page.evaluate(() => {
          const out: string[] = [];
          const vw = window.innerWidth;
          const vh = window.innerHeight;
          for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
            const cs = getComputedStyle(el);
            if (/(auto|scroll)/.test(cs.overflowY) && el.offsetWidth - el.clientWidth > 0.5) out.push(`${el.className}: scroll-bar gutter`);
          }
          for (const el of Array.from(document.querySelectorAll<HTMLElement>('.panel'))) {
            if (getComputedStyle(el).clipPath !== 'none') continue; // the instrument cluster is visually hidden (read by screen readers) while the cockpit shows the same on its dashboard
            if (el.scrollHeight > el.clientHeight + 1) out.push(`${el.className}: content ${el.scrollHeight}px > box ${el.clientHeight}px`);
          }
          for (const sel of ['.fl-menu', '.fl-mission', '.fl-corner', '.fl-cluster', '.fl-result', '.fl-caption']) {
            const el = document.querySelector(sel);
            if (!el) continue;
            const r = el.getBoundingClientRect();
            if (r.left < -0.5 || r.top < -0.5 || r.right > vw + 0.5 || r.bottom > vh + 0.5) out.push(`${sel} leaves the screen: ${[r.left, r.top, r.right, r.bottom].map(Math.round).join(',')} in ${vw}×${vh}`);
          }
          const root = document.scrollingElement;
          if (root && (root.scrollHeight > root.clientHeight + 1 || root.scrollWidth > root.clientWidth + 1)) out.push('the page scrolls');
          // colours: nothing in the UI layer may be green
          const props = ['color', 'background-color', 'border-top-color', 'outline-color', 'fill', 'stroke'];
          for (const el of Array.from(document.querySelectorAll('.ui-layer, .ui-layer *'))) {
            const cs = getComputedStyle(el);
            for (const p of props) {
              const m = cs.getPropertyValue(p).match(/rgba?\(([^)]+)\)/);
              if (!m || !m[1]) continue;
              const [r = 0, g = 0, b = 0, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
              if (a < 0.05) continue;
              const max = Math.max(r, g, b);
              const d = max - Math.min(r, g, b);
              if (max === 0 || d / max < 0.25) continue;
              const hue = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
              if (hue >= 75 && hue <= 210) out.push(`${el.className} ${p}=${cs.getPropertyValue(p)} (hue ${hue.toFixed(0)}°)`);
            }
          }
          return out;
        });
        expect(audit, `${viewport.width}×${viewport.height}, ${stage}`).toEqual([]);
        if (stage === 'result') {
          await page.getByTestId('flight-menu-back').click();
          await expect(page.getByTestId('flight-menu')).toBeVisible();
        }
      }
    }
  });
});

