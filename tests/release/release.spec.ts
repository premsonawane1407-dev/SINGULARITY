import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { collectErrors } from '../e2e/helpers';
import { serveDist } from './staticServer';

/** What must be true of the files that are actually published. */

const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };

let site: Awaited<ReturnType<typeof serveDist>>;
test.beforeEach(async () => {
  site = await serveDist();
});
test.afterEach(async () => {
  await site.close();
});

/** The first frame has been drawn (a cold shader compile takes about half a minute on the test GPU). */
const ready = (page: Page) => expect(page.locator('canvas.bh-canvas')).toHaveAttribute('data-ready', 'true', { timeout: 120_000 });

test('the published build starts clean below a sub-path: no errors, nothing from elsewhere, no debug handle, no source maps', async ({ page }) => {
  const errors = collectErrors(page);
  const requests: string[] = [];
  page.context().on('request', (r) => requests.push(r.url()));
  await page.goto(site.url);
  await ready(page);

  expect(await page.evaluate(() => window.__SINGULARITY__ === undefined)).toBe(true);
  await page.getByTestId('settings').click();
  await expect(page.getByTestId('app-version')).toContainText(version);

  // The install manifest and its icon
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!;
    const data = (await (await fetch(link.href)).json()) as { name: string; start_url: string; icons: Array<{ src: string }> };
    const icon = await fetch(new URL(data.icons[0]!.src, link.href));
    return { name: data.name, start: new URL(data.start_url, link.href).href, iconOk: icon.ok, iconType: icon.headers.get('content-type') };
  });
  expect(manifest.name).toContain('SINGULARITY');
  expect(manifest.start).toBe(site.url);
  expect(manifest.iconOk).toBe(true);
  expect(manifest.iconType).toContain('image/svg+xml');

  const origin = new URL(site.url).origin;
  expect(requests.filter((u) => !u.startsWith(`${origin}/`) && !u.startsWith('data:') && !u.startsWith('blob:'))).toEqual([]);
  const code = requests.filter((u) => /\.(js|css)$/.test(u));
  expect(code.length).toBeGreaterThan(2);
  for (const url of new Set(code)) expect(await (await fetch(url)).text(), url).not.toContain('sourceMappingURL=');
  expect(errors.errors).toEqual([]);
});

test('after one visit it starts again with the server gone', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(site.url);
  await ready(page);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 30_000 });

  await site.close();
  await expect(fetch(site.url)).rejects.toThrow(); // really gone, not merely "emulated offline"

  errors.errors.length = 0;
  await page.reload();
  await ready(page);
  await expect(page.getByTestId('settings')).toBeVisible();
  expect(errors.errors).toEqual([]);
});
