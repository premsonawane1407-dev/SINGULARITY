import { test } from '@playwright/test';
import { openObservatory, settleCamera, stopAutoOrbit } from './helpers';

/**
 * Not a regression test: writes full-resolution screenshots to artifacts/screens/ for visual review.
 *   PowerShell:  $env:CAPTURE = '1'; npx playwright test capture
 */
test.skip(!process.env['CAPTURE'], 'set CAPTURE=1 to write review screenshots');

const OUT = 'artifacts/screens';

test('capture review screenshots', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openObservatory(page);
  await stopAutoOrbit(page);
  await settleCamera(page);
  await page.screenshot({ path: `${OUT}/01-default.png` });

  await page.getByRole('tab', { name: 'Tools' }).click();
  await page.screenshot({ path: `${OUT}/01c-tools.png` });
  await page.getByRole('tab', { name: 'Light & disk' }).click();
  await page.screenshot({ path: `${OUT}/01b-light-and-disk.png` });
  await page.getByRole('tab', { name: 'Scene' }).click();

  await page.getByTestId('preset-edge-on').click();
  await settleCamera(page);
  await page.screenshot({ path: `${OUT}/02-edge-on.png` });

  await page.getByTestId('preset-face-on').click();
  await settleCamera(page);
  await page.screenshot({ path: `${OUT}/03-face-on.png` });

  await page.getByTestId('preset-close-up').click();
  await settleCamera(page);
  await page.screenshot({ path: `${OUT}/04-close-up.png` });

  await page.getByTestId('reset-view').click();
  await settleCamera(page);
  await page.getByRole('radio', { name: 'Physics', exact: true }).click();
  await page.screenshot({ path: `${OUT}/05-physics-mode.png` });
  await page.getByRole('tab', { name: 'Scales' }).click();
  await page.screenshot({ path: `${OUT}/06-physics-scales.png` });
  await page.getByRole('radio', { name: 'Observatory', exact: true }).click();

  await page.getByTestId('settings').click();
  await page.screenshot({ path: `${OUT}/07-settings.png` });
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 1280, height: 720 });
  await settleCamera(page);
  await page.screenshot({ path: `${OUT}/08-1280x720.png` });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/09-mobile.png` });
});
