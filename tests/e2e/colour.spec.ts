import { expect, test, type Page } from '@playwright/test';
import { collectErrors, openObservatory, sample, sampleRegion, setParams, settleCamera, stopAutoOrbit, telemetry } from './helpers';

/** Disk colour schemes: each one must show its defining colour character, and none may change the geometry. */

type Mean = { r: number; g: number; b: number; lit: number };

async function prepare(page: Page, scheme: string, params: Parameters<typeof setParams>[1] = {}) {
  await openObservatory(page);
  await stopAutoOrbit(page);
  await setParams(page, { glow: 0, starfield: false, ...params });
  await page.evaluate((s) => window.__SINGULARITY__!.store.getState().setColorScheme(s as never), scheme);
  await settleCamera(page);
}

/** Mean RGB of the lit pixels (R+G+B > 30) inside a box given in drawing-buffer pixels. */
async function meanColour(page: Page, x: number, y: number, w: number, h: number): Promise<Mean> {
  const region = await sampleRegion(page, x, y, w, h);
  let r = 0;
  let g = 0;
  let b = 0;
  let lit = 0;
  for (let i = 0; i < region.data.length; i += 4) {
    const R = region.data[i] ?? 0;
    const G = region.data[i + 1] ?? 0;
    const B = region.data[i + 2] ?? 0;
    if (R + G + B > 30) {
      r += R;
      g += G;
      b += B;
      lit += 1;
    }
  }
  return lit === 0 ? { r: 0, g: 0, b: 0, lit: 0 } : { r: r / lit, g: g / lit, b: b / lit, lit };
}

/** Face-on at 60 M: a disk radius r sits ≈ 12.3 · r pixels (at 612 px height) from the centre. */
async function faceOnRing(page: Page, rInner: number, rOuter: number): Promise<Mean> {
  await page.evaluate(() => window.__SINGULARITY__!.controller.setCameraState({ distance: 60, polar: 0.001, azimuth: 0, shiftX: 0, shiftY: 0 }));
  await settleCamera(page);
  const { width, height } = await telemetry(page);
  const scale = height / (2 * Math.tan((45 * Math.PI) / 360)) / 60; // pixels per M at the disk plane
  const x0 = Math.floor(width / 2 + rInner * scale);
  const w = Math.floor((rOuter - rInner) * scale);
  return meanColour(page, x0, Math.floor(height / 2) - 4, w, 8);
}

const SCHEMES = ['emerald', 'blackbody', 'thermal', 'radio', 'redshift'] as const;

test.describe('Disk colour schemes — what each one looks like', () => {
  test('Emerald (default, artistic): green-dominant disk', async ({ page }) => {
    await openObservatory(page);
    await stopAutoOrbit(page);
    await setParams(page, { glow: 0, starfield: false });
    expect(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.colorScheme)).toBe('emerald');
    const c = await faceOnRing(page, 9, 20);
    console.log('emerald', JSON.stringify(c));
    expect(c.lit).toBeGreaterThan(100);
    expect(c.g).toBeGreaterThan(c.r * 1.08);
    expect(c.g).toBeGreaterThan(c.b);
  });

  test('Blackbody (physical colour): warm outside, whiter and bluer toward the hot inner disk; never green', async ({ page }) => {
    await prepare(page, 'blackbody');
    const inner = await faceOnRing(page, 7.5, 11);
    const outer = await faceOnRing(page, 19, 23.5);
    console.log('blackbody inner', JSON.stringify(inner), 'outer', JSON.stringify(outer));
    expect(inner.lit).toBeGreaterThan(30);
    expect(outer.lit).toBeGreaterThan(30);
    expect(outer.r).toBeGreaterThan(outer.b * 1.25); // orange-ish where the gas is cooler
    const innerBlueRatio = inner.b / inner.r;
    const outerBlueRatio = outer.b / outer.r;
    expect(innerBlueRatio).toBeGreaterThan(outerBlueRatio + 0.1); // hotter ⇒ bluer
    for (const c of [inner, outer]) {
      expect(c.g).toBeLessThanOrEqual(Math.max(c.r, c.b) + 1); // a blackbody is never green-dominant
    }
  });

  test('Thermal (Inferno false colour): red/orange/purple, never green-dominant', async ({ page }) => {
    await prepare(page, 'thermal');
    const c = await faceOnRing(page, 8, 21);
    console.log('thermal', JSON.stringify(c));
    expect(c.lit).toBeGreaterThan(100);
    expect(c.r).toBeGreaterThan(c.g * 1.2);
    expect(c.r).toBeGreaterThan(c.b);
  });

  test('Radio (gold false colour): red ≥ green ≥ blue, strongly orange in the dimmer disk', async ({ page }) => {
    await prepare(page, 'radio');
    const outer = await faceOnRing(page, 17, 23.5);
    const inner = await faceOnRing(page, 7.5, 11);
    console.log('radio inner', JSON.stringify(inner), 'outer', JSON.stringify(outer));
    for (const c of [outer, inner]) {
      expect(c.lit).toBeGreaterThan(30);
      expect(c.r).toBeGreaterThanOrEqual(c.g - 1);
      expect(c.g).toBeGreaterThanOrEqual(c.b - 1);
    }
    expect(outer.r).toBeGreaterThan(outer.b + 40);
    expect(inner.g).toBeGreaterThan(outer.g); // brighter ⇒ closer to yellow-white
  });

  test('Redshift map: blue on the approaching side, red on the receding side; neutral without curved spacetime', async ({ page }) => {
    await prepare(page, 'redshift');
    const { width, height } = await telemetry(page);
    const band = async () => ({
      left: await meanColour(page, Math.floor(0.3 * width), Math.floor(0.47 * height), Math.floor(0.1 * width), Math.floor(0.08 * height)),
      right: await meanColour(page, Math.floor(0.6 * width), Math.floor(0.47 * height), Math.floor(0.1 * width), Math.floor(0.08 * height)),
    });
    const { left, right } = await band();
    console.log('redshift left', JSON.stringify(left), 'right', JSON.stringify(right));
    expect(left.lit).toBeGreaterThan(200);
    expect(right.lit).toBeGreaterThan(200);
    expect(left.b).toBeGreaterThan(left.r); // approaching gas: blueshift
    expect(right.r).toBeGreaterThan(right.b * 1.15); // receding gas + gravitational redshift

    await setParams(page, { lensing: false }); // flat: g ≡ 1 → grey
    const flat = await band();
    for (const c of [flat.left, flat.right]) {
      expect(c.lit).toBeGreaterThan(200);
      expect(Math.abs(c.r - c.b)).toBeLessThan(0.12 * Math.max(c.r, c.b, 1));
    }
  });

  test('no scheme touches the geometry: the shadow stays exactly black and the critical curve does not move', async ({ page }) => {
    await openObservatory(page);
    await stopAutoOrbit(page);
    await setParams(page, { glow: 0, starfield: false, overlayCritical: true });
    const { width, height } = await telemetry(page);
    const alpha = Math.asin(((3 * Math.sqrt(3)) / 60) * Math.sqrt(1 - 2 / 60));
    const predicted = (Math.tan(alpha) * height) / (2 * Math.tan((45 * Math.PI) / 360));
    for (const scheme of SCHEMES) {
      await page.evaluate((s) => window.__SINGULARITY__!.store.getState().setColorScheme(s as never), scheme);
      await settleCamera(page);
      const [centre] = (await sample(page, [{ x: width / 2, y: height / 2 }])).pixels;
      expect(centre!.slice(0, 3), `${scheme}: shadow centre`).toEqual([0, 0, 0]);
      // the thin critical-curve line sits at the same pixel radius under every scheme
      const row = await sampleRegion(page, Math.floor(width / 2) + Math.floor(predicted) - 6, Math.floor(height / 2), 12, 1);
      let brightest = 0;
      let at = -1;
      for (let i = 0; i < row.width; i++) {
        const lum = (row.data[i * 4] ?? 0) + (row.data[i * 4 + 1] ?? 0) + (row.data[i * 4 + 2] ?? 0);
        if (lum > brightest) {
          brightest = lum;
          at = i;
        }
      }
      expect(brightest, `${scheme}: line present`).toBeGreaterThan(60);
      expect(Math.abs(at - 6), `${scheme}: line position`).toBeLessThanOrEqual(3);
    }
  });

  test('every scheme keeps the frame time interactive', async ({ page }) => {
    await openObservatory(page);
    await stopAutoOrbit(page);
    for (const scheme of SCHEMES) {
      await page.evaluate((s) => window.__SINGULARITY__!.store.getState().setColorScheme(s as never), scheme);
      await page.waitForTimeout(1800);
      const t = await telemetry(page);
      console.log(`${scheme}: ${t.frameMs.toFixed(1)} ms`);
      if (!t.software) expect(t.frameMs, scheme).toBeLessThan(40);
    }
  });
});

test.describe('Disk colour schemes — the Colour tab', () => {
  test('lists five schemes as a radio group, labels how honest each is, shows a legend, keyboard works', async ({ page }) => {
    const { errors } = collectErrors(page);
    await openObservatory(page);
    await page.getByRole('tab', { name: 'Colour' }).click();

    const group = page.getByRole('radiogroup', { name: 'Disk colour scheme' });
    await expect(group.getByRole('radio')).toHaveCount(5);
    await expect(page.getByTestId('scheme-emerald')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('scheme-kind')).toHaveText('artistic');
    await expect(page.getByTestId('colour-legend')).toBeVisible();

    const expectedKinds: Record<string, string> = {
      blackbody: 'physical colour',
      thermal: 'false colour',
      radio: 'false colour',
      redshift: 'data map',
      emerald: 'artistic',
    };
    for (const id of ['blackbody', 'thermal', 'radio', 'redshift', 'emerald']) {
      await page.getByTestId(`scheme-${id}`).click();
      await expect(page.getByTestId(`scheme-${id}`)).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByTestId('scheme-kind')).toHaveText(expectedKinds[id]!);
      expect(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.colorScheme)).toBe(id);
    }

    await page.getByTestId('scheme-emerald').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('scheme-blackbody')).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('scheme-emerald')).toHaveAttribute('aria-checked', 'true');
    expect(errors).toEqual([]);
  });

  test('Blackbody states its temperature scale in kelvin, and the Disk temperature slider speaks kelvin only there', async ({ page }) => {
    await openObservatory(page);
    await page.getByRole('tab', { name: 'Light & disk' }).click();
    await expect(page.getByText('1.00×').first()).toBeVisible();
    await page.getByRole('tab', { name: 'Colour' }).click();
    await page.getByTestId('scheme-blackbody').click();
    await expect(page.getByTestId('scheme-peak')).toContainText('6 000 K');
    await expect(page.getByTestId('scheme-about')).toContainText('visualisation choice');
    await page.getByRole('tab', { name: 'Light & disk' }).click();
    await expect(page.getByText('peak 6 000 K')).toBeVisible();
    await page.getByRole('slider', { name: 'Disk temperature' }).press('End');
    await expect(page.getByText('peak 10 800 K')).toBeVisible();
  });

  test('says so when the disk is off', async ({ page }) => {
    await openObservatory(page);
    await setParams(page, { disk: false });
    await page.getByRole('tab', { name: 'Colour' }).click();
    await expect(page.getByText('nothing to colour')).toBeVisible();
  });

  test('the Physics panel says what the colours are and are not', async ({ page }) => {
    await openObservatory(page);
    await page.getByRole('radio', { name: 'Physics', exact: true }).click();
    await expect(page.locator('.physics-panel')).toContainText('Blackbody is the colour of a Planck spectrum');
    await expect(page.locator('.physics-panel')).toContainText('false-colour maps');
  });
});

test.describe('Disk colour schemes — share links and reset', () => {
  test('a link carries the scheme; an unknown scheme is rejected and reported', async ({ page }) => {
    await openObservatory(page, '#v=1&cs=redshift&d=30');
    await expect(page.getByTestId('notice')).toContainText('Shared view opened');
    expect(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.colorScheme)).toBe('redshift');
    await page.getByRole('tab', { name: 'Colour' }).click();
    await expect(page.getByTestId('scheme-redshift')).toHaveAttribute('aria-checked', 'true');
  });

  test('a hostile scheme value changes nothing', async ({ page }) => {
    const { errors } = collectErrors(page);
    await openObservatory(page, '#v=1&cs=__proto__&d=30');
    await expect(page.getByTestId('notice')).toContainText('invalid value');
    expect(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.colorScheme)).toBe('emerald');
    expect(errors).toEqual([]);
  });

  test('Copy link includes the scheme; Reset settings returns to Emerald', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openObservatory(page);
    await stopAutoOrbit(page);
    await page.getByRole('tab', { name: 'Colour' }).click();
    await page.getByTestId('scheme-thermal').click();
    await page.getByRole('tab', { name: 'Tools' }).click();
    await page.getByTestId('copy-link').click();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toContain('&cs=thermal');

    await page.getByTestId('reset-settings').click();
    expect(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.colorScheme)).toBe('emerald');
  });
});
