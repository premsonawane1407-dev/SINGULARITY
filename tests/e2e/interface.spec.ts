import { expect, test, type Page } from '@playwright/test';
import { openObservatory } from './helpers';

/**
 * Interface requirements from the project owner:
 *  - a transparent "liquid glass" look — the interface itself has no green, cyan or blue;
 *  - no scroll bars of any kind.
 * The menus, star chart and other places have the same rules applied to them in hub.spec.ts.
 */

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
];

/** Measures the width/height of any scroll-bar gutter and reports panels whose content does not fit. */
/** Experiments mode with bodies in flight: the fullest the panel gets (a star launcher with its size slider, six bodies listed). */
async function fillExperiments(page: Page) {
  await page.getByRole('radio', { name: 'Experiments', exact: true }).click();
  await page.getByRole('radio', { name: 'Star', exact: true }).click();
  for (let i = 0; i < 6; i++) await page.getByTestId('exp-launch').click();
}

async function scrollAudit(page: Page) {
  return page.evaluate(() => {
    const gutters: string[] = [];
    const clipped: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
      const cs = getComputedStyle(el);
      const label = `${el.tagName.toLowerCase()}.${el.className}`;
      if (/(auto|scroll)/.test(cs.overflowY)) {
        const gutter = el.offsetWidth - el.clientWidth - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
        if (gutter > 0.5) gutters.push(`${label}: ${gutter}px vertical gutter`);
      }
      if (/(auto|scroll)/.test(cs.overflowX)) {
        const gutter = el.offsetHeight - el.clientHeight - parseFloat(cs.borderTopWidth) - parseFloat(cs.borderBottomWidth);
        if (gutter > 0.5) gutters.push(`${label}: ${gutter}px horizontal gutter`);
      }
    }
    // the top bar must also stay inside the screen (three mode tabs + four buttons on a phone)
    const bar = document.querySelector<HTMLElement>('.topbar');
    if (bar && bar.scrollWidth > bar.clientWidth + 1) clipped.push(`topbar: content ${bar.scrollWidth}px > box ${bar.clientWidth}px`);
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('.panel, .physics-panel, .popover'))) {
      if (el.scrollHeight > el.clientHeight + 1) clipped.push(`${el.className}: content ${el.scrollHeight}px > box ${el.clientHeight}px`);
    }
    const root = document.scrollingElement;
    const pageScrolls = !!root && (root.scrollHeight > root.clientHeight + 1 || root.scrollWidth > root.clientWidth + 1);
    return { gutters, clipped, pageScrolls };
  });
}

test.describe('Interface — neutral liquid glass, no scroll bars', () => {
  for (const viewport of VIEWPORTS) {
    test(`nothing scrolls and no scroll bar is drawn at ${viewport.width}×${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openObservatory(page);

      let audit = await scrollAudit(page);
      expect(audit.gutters, 'scroll-bar gutters (observatory)').toEqual([]);
      expect(audit.clipped, 'panels that need scrolling (observatory)').toEqual([]);
      expect(audit.pageScrolls).toBe(false);

      // Control panel, every tab.
      for (const name of ['Tools', 'Colour', 'Light & disk', 'Scene']) {
        await page.getByRole('tab', { name }).click();
        audit = await scrollAudit(page);
        expect(audit.gutters, `scroll-bar gutters (controls: ${name})`).toEqual([]);
        expect(audit.clipped, `panels that need scrolling (controls: ${name})`).toEqual([]);
      }

      // Physics mode, every tab.
      await page.getByRole('radio', { name: 'Physics', exact: true }).click();
      for (const name of ['This mode', 'Scales', 'Validation']) {
        await page.getByRole('tab', { name }).click();
        audit = await scrollAudit(page);
        expect(audit.gutters, `scroll-bar gutters (physics: ${name})`).toEqual([]);
        expect(audit.clipped, `panels that need scrolling (physics: ${name})`).toEqual([]);
      }
      await page.getByRole('radio', { name: 'Observatory', exact: true }).click();

      // Experiments mode, every tab, with a full launcher and six bodies listed.
      await fillExperiments(page);
      for (const name of ['Bodies', 'About', 'Launch']) {
        await page.getByRole('tab', { name }).click();
        audit = await scrollAudit(page);
        expect(audit.gutters, `scroll-bar gutters (experiments: ${name})`).toEqual([]);
        expect(audit.clipped, `panels that need scrolling (experiments: ${name})`).toEqual([]);
        expect(audit.pageScrolls).toBe(false);
      }
      await page.getByRole('radio', { name: 'Observatory', exact: true }).click();

      // Settings popover.
      await page.getByTestId('settings').click();
      await expect(page.getByTestId('settings-popover')).toBeVisible();
      audit = await scrollAudit(page);
      expect(audit.gutters, 'scroll-bar gutters (settings)').toEqual([]);
      expect(audit.clipped, 'panels that need scrolling (settings)').toEqual([]);
    });
  }

  test('phone width (390×844): every drawer tab fits without scrolling and all six camera presets are reachable', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openObservatory(page);

    // The six presets sit inside the screen, in a grid that does not scroll sideways.
    const presets = await page.evaluate(() => {
      const row = document.querySelector<HTMLElement>('.bar-presets')!;
      const boxes = Array.from(row.querySelectorAll<HTMLElement>('.preset-btn')).map((b) => {
        const r = b.getBoundingClientRect();
        return { label: b.textContent ?? '', left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      });
      return { boxes, scrollable: row.scrollWidth > row.clientWidth + 1, vw: window.innerWidth, vh: window.innerHeight };
    });
    expect(presets.boxes).toHaveLength(6);
    for (const b of presets.boxes) {
      expect(b.left, b.label).toBeGreaterThanOrEqual(0);
      expect(b.right, b.label).toBeLessThanOrEqual(presets.vw);
      expect(b.bottom, b.label).toBeLessThanOrEqual(presets.vh);
    }
    expect(presets.scrollable).toBe(false);

    // Controls drawer, every tab; then the information drawer.
    await page.getByTestId('toggle-right').click();
    for (const name of ['Scene', 'Light & disk', 'Colour', 'Tools']) {
      await page.getByRole('tab', { name }).click();
      const audit = await scrollAudit(page);
      expect(audit.gutters, `gutters (phone, controls: ${name})`).toEqual([]);
      expect(audit.clipped, `drawer needs scrolling (phone, controls: ${name})`).toEqual([]);
      expect(audit.pageScrolls).toBe(false);
    }
    // Experiments mode on a phone: its panel is a drawer too.
    await fillExperiments(page);
    for (const name of ['Bodies', 'About', 'Launch']) {
      await page.getByRole('tab', { name }).click();
      const audit = await scrollAudit(page);
      expect(audit.gutters, `gutters (phone, experiments: ${name})`).toEqual([]);
      expect(audit.clipped, `drawer needs scrolling (phone, experiments: ${name})`).toEqual([]);
      expect(audit.pageScrolls).toBe(false);
    }
    await page.getByRole('radio', { name: 'Observatory', exact: true }).click();
    await page.getByTestId('toggle-left').click();
    const info = await scrollAudit(page);
    expect(info.clipped, 'drawer needs scrolling (phone, information)').toEqual([]);
    expect(info.pageScrolls).toBe(false);
  });

  test('scroll bars are suppressed by style as well (fallback scrolling stays invisible)', async ({ page }) => {
    await openObservatory(page);
    const result = await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.cssText = 'position:fixed;left:0;top:0;width:60px;height:60px;overflow:scroll;visibility:hidden';
      probe.innerHTML = '<div style="width:300px;height:300px"></div>';
      document.body.appendChild(probe);
      const gutter = probe.offsetWidth - probe.clientWidth;
      probe.remove();
      return { gutter, scrollbarWidth: getComputedStyle(document.body).scrollbarWidth };
    });
    expect(result.gutter).toBe(0); // even a forced overflow:scroll box draws no scroll bar
  });

  test('interface colours are warm or neutral — no green, cyan or blue anywhere in the UI layer', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS[0]!);
    await openObservatory(page);
    await fillExperiments(page); // the Experiments panel and its coloured markers' legend dots
    await page.getByRole('tab', { name: 'Bodies' }).click();
    await page.getByRole('radio', { name: 'Physics', exact: true }).click(); // include its colours too
    await page.getByTestId('settings').click();

    const offenders = await page.evaluate(() => {
      const props = ['color', 'background-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'outline-color', 'stop-color', 'fill', 'stroke'];
      const parse = (v: string) => {
        const m = v.match(/rgba?\(([^)]+)\)/);
        if (!m || !m[1]) return null;
        const [r = 0, g = 0, b = 0, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
        return { r, g, b, a };
      };
      const bad: string[] = [];
      for (const el of Array.from(document.querySelectorAll('.ui-layer, .ui-layer *'))) {
        const cs = getComputedStyle(el);
        for (const p of props) {
          const c = parse(cs.getPropertyValue(p));
          if (!c || c.a < 0.05) continue;
          const max = Math.max(c.r, c.g, c.b);
          const min = Math.min(c.r, c.g, c.b);
          const d = max - min;
          if (max === 0 || d / max < 0.25) continue; // grey / white / black
          const hue =
            60 * (max === c.r ? ((c.g - c.b) / d + 6) % 6 : max === c.g ? (c.b - c.r) / d + 2 : (c.r - c.g) / d + 4);
          if (hue >= 75 && hue <= 270) bad.push(`${el.tagName.toLowerCase()}.${(el as HTMLElement).className || ''} ${p}=${cs.getPropertyValue(p)} (hue ${hue.toFixed(0)}°)`);
        }
      }
      return bad;
    });
    expect(offenders).toEqual([]);
  });

  test('panels are translucent glass (blurred backdrop, partly transparent fill)', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS[0]!);
    await openObservatory(page);
    const info = await page.evaluate(() => {
      const el = document.querySelector('.panel-left') as HTMLElement;
      const cs = getComputedStyle(el);
      return { filter: cs.backdropFilter || cs.getPropertyValue('-webkit-backdrop-filter'), bg: cs.backgroundColor };
    });
    expect(info.filter).toContain('blur');
    // Fill is a neutral grey (r = g = b) with partial alpha — translucent, never an opaque slab. A slight dark tint keeps
    // white text readable when a very bright part of the disk passes behind a panel.
    const m = info.bg.match(/rgba\((\d+), (\d+), (\d+), (0\.\d+)\)/);
    expect(m, `fill colour ${info.bg}`).not.toBeNull();
    expect(m![1]).toBe(m![2]);
    expect(m![2]).toBe(m![3]);
    expect(Number(m![4])).toBeLessThan(0.6);
  });
});
