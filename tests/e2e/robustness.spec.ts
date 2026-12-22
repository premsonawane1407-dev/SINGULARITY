import { expect, test, type Page } from '@playwright/test';
import { collectErrors, openObservatory, stopAutoOrbit } from './helpers';

/**
 * Milestone 09: things that must hold on a real machine, not only on the development one — a slow GPU degrades gracefully,
 * a lost graphics context comes back, a phone gets a usable game, and every control can be named by assistive technology.
 */

test.describe('Milestone 09 — robustness', () => {
  test('a slow machine gets a softer picture, not a stutter: adaptive resolution lowers the pixel count and can be turned off', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = collectErrors(page);
    await openObservatory(page);
    // Automation starts with the governor off (tests compare pixels at a fixed size); this test switches it on.
    expect(await page.evaluate(() => window.__SINGULARITY__!.ui.getState().adaptive)).toBe(false);
    await page.getByTestId('settings').click();
    const toggle = page.getByRole('switch', { name: /Adaptive resolution/ });
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');

    const full = await page.evaluate(() => {
      const t = window.__SINGULARITY__!.getTelemetry();
      return { w: t.width, h: t.height };
    });
    // A main thread that needs 45 ms per frame is a 22 fps machine whatever the reason: the same signal the governor sees on a slow GPU.
    await page.evaluate(() => {
      const hog = () => {
        const t = performance.now();
        while (performance.now() - t < 45) {
          /* burn */
        }
        (window as unknown as { __hog: number }).__hog = requestAnimationFrame(hog);
      };
      (window as unknown as { __hog: number }).__hog = requestAnimationFrame(hog);
    });
    await expect
      .poll(async () => (await page.evaluate(() => window.__SINGULARITY__!.getTelemetry().adaptiveScale)), { timeout: 40_000, intervals: [500] })
      .toBeLessThan(0.8);
    const lowered = await page.evaluate(() => {
      const t = window.__SINGULARITY__!.getTelemetry();
      return { w: t.width, h: t.height, s: t.adaptiveScale };
    });
    expect(lowered.w).toBeLessThan(full.w * 0.85);
    expect(lowered.h).toBeLessThan(full.h * 0.85);
    await expect(page.getByTestId('perf')).toContainText('auto');

    // Turning the setting off restores the preset's own size at once.
    await page.evaluate(() => cancelAnimationFrame((window as unknown as { __hog: number }).__hog));
    await page.evaluate(() => window.__SINGULARITY__!.ui.getState().setAdaptive(false));
    await expect
      .poll(async () => (await page.evaluate(() => window.__SINGULARITY__!.getTelemetry().width)), { timeout: 10_000 })
      .toBe(full.w);
    expect(errors.errors).toEqual([]);
  });

  test('a still picture that is redrawn now and then is not mistaken for a slow machine', async ({ page }) => {
    test.setTimeout(150_000);
    await openObservatory(page);
    await stopAutoOrbit(page);
    await page.evaluate(async () => {
      const app = window.__SINGULARITY__!;
      app.store.getState().setPaused(true); // nothing moves, so a frame is drawn only when something changes
      app.ui.getState().setAdaptive(true);
      for (let i = 0; i < 60; i++) {
        app.store.getState().setExposure(1 + (i % 2) * 0.01); // ten redraws a second, as a slow slider drag would cause
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    });
    expect(await page.evaluate(() => window.__SINGULARITY__!.getTelemetry().adaptiveScale)).toBe(1);
  });

  test('a lost graphics context is announced and the picture comes back when the browser restores it', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = collectErrors(page);
    await openObservatory(page);
    await page.evaluate(() => {
      const gl = document.querySelector<HTMLCanvasElement>('canvas.bh-canvas')!.getContext('webgl2')!;
      const ext = gl.getExtension('WEBGL_lose_context')!;
      (window as unknown as { __loseExt: WEBGL_lose_context }).__loseExt = ext;
      ext.loseContext();
    });
    await expect(page.getByTestId('status-context-lost')).toBeVisible();
    await page.evaluate(() => (window as unknown as { __loseExt: WEBGL_lose_context }).__loseExt.restoreContext());
    await expect.poll(async () => page.evaluate(() => window.__SINGULARITY__!.getStatus()), { timeout: 90_000 }).toBe('running');
    await expect(page.getByTestId('status-context-lost')).toHaveCount(0);
    // and it draws again: the black hole's disk is lit
    await page.waitForTimeout(500);
    const { lit } = await page.evaluate(() => window.__SINGULARITY__!.controller.countLitPixels(0.05));
    expect(lit).toBeGreaterThan(2000);
    expect(errors.errors.filter((e) => !/context/i.test(e))).toEqual([]);
  });

  test('every control has a name that assistive technology can read, in every mode', async ({ page }) => {
    test.setTimeout(150_000);
    await openObservatory(page);
    const audit = (label: string) =>
      page.evaluate((where) => {
        const nameOf = (el: Element): string => {
          const direct = el.getAttribute('aria-label');
          if (direct?.trim()) return direct.trim();
          const by = el.getAttribute('aria-labelledby');
          if (by) {
            const text = by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
            if (text) return text;
          }
          const id = el.getAttribute('id');
          const label = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : el.closest('label');
          if (label?.textContent?.trim()) return label.textContent.trim();
          if (el.textContent?.trim()) return el.textContent.trim();
          return (el.getAttribute('title') ?? '').trim();
        };
        const problems: string[] = [];
        const controls = Array.from(document.querySelectorAll('button, input, select, textarea, [role="button"], [role="switch"], [role="radio"], [role="slider"], [role="tab"], [role="option"], a[href]'));
        for (const el of controls) {
          const style = getComputedStyle(el as HTMLElement);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          if (!nameOf(el)) problems.push(`${where}: <${el.tagName.toLowerCase()} ${el.getAttribute('data-testid') ?? el.className}> has no accessible name`);
        }
        const ids = Array.from(document.querySelectorAll('[id]')).map((e) => e.id);
        for (const id of new Set(ids.filter((v, i) => ids.indexOf(v) !== i))) problems.push(`${where}: duplicate id "${id}"`);
        return problems;
      }, label);

    const problems: string[] = [];
    expect(await page.evaluate(() => document.documentElement.lang)).toBe('en');
    expect((await page.title()).length).toBeGreaterThan(5);
    problems.push(...(await audit('observatory')));
    await page.getByTestId('settings').click();
    problems.push(...(await audit('settings')));
    await page.keyboard.press('Escape');
    await page.getByRole('radio', { name: 'Experiments', exact: true }).click();
    problems.push(...(await audit('experiments')));
    await page.getByRole('radio', { name: 'Physics', exact: true }).click();
    problems.push(...(await audit('physics')));
    await page.getByRole('radio', { name: 'Fly', exact: true }).click();
    await expect(page.getByTestId('flight-menu')).toBeVisible();
    problems.push(...(await audit('fly menu')));
    await page.getByTestId('flight-choice-free').click();
    await page.getByTestId('flight-start').click();
    await expect(page.getByTestId('flight-hud')).toBeVisible();
    problems.push(...(await audit('fly hud')));
    expect(problems).toEqual([]);
  });

  test('keyboard focus is visible on the controls', async ({ page }) => {
    test.setTimeout(120_000);
    await openObservatory(page);
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        const s = getComputedStyle(el);
        const outlined = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0;
        const shadow = s.boxShadow !== 'none';
        return { name: el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30) ?? el.tagName, visible: outlined || shadow || el.tagName === 'CANVAS' };
      });
      if (info) {
        seen.add(info.name);
        expect(info.visible, `focus indicator on "${info.name}"`).toBe(true);
      }
    }
    expect(seen.size).toBeGreaterThan(4);
  });
});

test.describe('Milestone 09 — phones', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  async function startFree(page: Page) {
    await openObservatory(page);
    await page.getByRole('radio', { name: 'Fly', exact: true }).tap();
    await page.getByTestId('flight-choice-free').tap();
    await page.getByTestId('flight-start').tap();
    await expect(page.getByTestId('flight-hud')).toBeVisible();
  }

  test('a touch screen starts at the Low preset and can fly: on-screen buttons thrust, brake and look', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = collectErrors(page);
    await openObservatory(page);
    expect(await page.evaluate(() => window.__SINGULARITY__!.store.getState().params.quality)).toBe('low');
    await startFree(page);
    const pad = page.getByRole('group', { name: 'Flight controls' });
    await expect(pad).toBeVisible();
    const fuel0 = await page.evaluate(() => window.__SINGULARITY__!.controller.flight.ship!.fuelFraction);
    const speed0 = await page.evaluate(() => window.__SINGULARITY__!.controller.flight.ship!.speed);
    const thrust = page.getByTestId('flight-touch-thrust');
    await thrust.dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true });
    await page.waitForTimeout(600);
    await expect(page.getByTestId('flight-instruments')).toContainText('burning');
    await thrust.dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true });
    await page.waitForTimeout(200);
    const after = await page.evaluate(() => {
      const s = window.__SINGULARITY__!.controller.flight.ship!;
      return { fuel: s.fuelFraction, speed: s.speed };
    });
    expect(after.fuel).toBeLessThan(fuel0 - 0.001);
    expect(after.speed).toBeGreaterThan(speed0 + 0.005);
    // the buttons are on screen and inside the viewport
    for (const id of ['up', 'thrust', 'boost', 'down', 'reverse', 'brake', 'face-hole', 'face-velocity']) {
      const box = await page.getByTestId(`flight-touch-${id}`).boundingBox();
      expect(box, id).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(390);
      expect(box!.y + box!.height).toBeLessThanOrEqual(844);
      expect(box!.width).toBeGreaterThanOrEqual(44); // a finger-sized target
    }

    // Looking: a real finger drag on the picture (the browser's own touch input) turns the ship.
    const attitude = () => page.evaluate(() => JSON.stringify(window.__SINGULARITY__!.controller.flight.attitude));
    const before = await attitude();
    const touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 120, y: 330 }] });
    for (let x = 140; x <= 260; x += 20) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: 330 }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(attitude, { timeout: 5_000 }).not.toBe(before);

    await page.getByTestId('flight-touch-face-velocity').tap();
    await expect(page.getByTestId('flight-instruments')).toContainText('facing your velocity');
    await page.getByTestId('flight-touch-face-hole').tap();
    await expect(page.getByTestId('flight-instruments')).toContainText('facing the hole');
    expect(errors.errors).toEqual([]);
  });

  test('small phones, either way up: every mission is reachable, nothing scrolls, the controls do not collide', async ({ page }) => {
    test.setTimeout(150_000);
    await openObservatory(page);
    await page.getByRole('radio', { name: 'Fly', exact: true }).tap();
    await expect(page.getByTestId('flight-menu')).toBeVisible();
    const sizes = [
      { width: 844, height: 390 },
      { width: 667, height: 375 },
      { width: 390, height: 844 },
      { width: 360, height: 640 },
    ];
    for (const size of sizes) {
      const where = `${size.width}×${size.height}`;
      await page.setViewportSize(size);
      for (const id of ['tour', 'free', 'dive', 'isco', 'time-debt', 'edge']) {
        await page.getByTestId(`flight-choice-${id}`).tap();
        const fit = await page.evaluate((choice) => {
          const menu = document.querySelector<HTMLElement>('[data-testid="flight-menu"]')!;
          const m = menu.getBoundingClientRect();
          const inside = (testId: string) => {
            const r = document.querySelector(`[data-testid="${testId}"]`)!.getBoundingClientRect();
            return r.top >= m.top - 0.5 && r.bottom <= m.bottom + 0.5 && r.left >= m.left - 0.5 && r.right <= m.right + 0.5;
          };
          return {
            menuScrolls: menu.scrollHeight > menu.clientHeight + 1,
            pageScrolls: document.documentElement.scrollHeight > window.innerHeight + 1,
            onScreen: m.top >= 0 && m.bottom <= window.innerHeight + 0.5 && m.right <= window.innerWidth + 0.5,
            startInside: inside('flight-start'),
            rowInside: inside(`flight-choice-${choice}`),
          };
        }, id);
        expect(fit, `${where}, ${id}`).toEqual({ menuScrolls: false, pageScrolls: false, onScreen: true, startInside: true, rowInside: true });
      }
    }

    await page.getByTestId('flight-choice-dive').tap();
    await page.getByTestId('flight-start').tap();
    await expect(page.getByTestId('flight-hud')).toBeVisible();
    for (const size of sizes) {
      await page.setViewportSize(size);
      for (const view of ['cockpit', 'chase']) {
        const toggle = page.getByTestId('flight-view');
        if ((await page.locator(`.fl-hud.view-${view}`).count()) === 0) await toggle.tap();
        await expect(page.locator(`.fl-hud.view-${view}`)).toBeVisible();
        const clashes = await page.evaluate((v) => {
          const box = (s: string) => document.querySelector(s)?.getBoundingClientRect();
          const parts = [
            ['controls', box('.fl-touch')],
            ['mission', box('.fl-mission')],
            ['buttons', box('.fl-corner')],
            ...(v === 'chase' ? [['instruments', box('.fl-cluster')] as const] : []),
          ] as const;
          const out: string[] = [];
          for (let i = 0; i < parts.length; i++) {
            const [a, r] = parts[i]!;
            if (!r) continue;
            if (r.left < -0.5 || r.top < -0.5 || r.right > window.innerWidth + 0.5 || r.bottom > window.innerHeight + 0.5) out.push(`${a} off screen`);
            for (let j = i + 1; j < parts.length; j++) {
              const [b, q] = parts[j]!;
              if (q && r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom) out.push(`${a} over ${b}`);
            }
          }
          return out;
        }, view);
        await page.screenshot({ path: `test-results/phone-${size.width}x${size.height}-${view}.png` });
        expect.soft(clashes, `${size.width}×${size.height}, ${view}`).toEqual([]);
      }
    }
  });
});
