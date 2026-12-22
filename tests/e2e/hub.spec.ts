import { expect, test, type Page } from '@playwright/test';
import { collectErrors } from './helpers';

/**
 * The game around the simulations: title, menus, star chart, overlays and the places.
 * The owner's rules hold here too — no scroll bars of any kind, and no green, cyan or blue in the interface — so every
 * screen is measured at a desktop size and at both phone orientations. Screenshots are left in test-results/hub/.
 */

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 720 },
  { name: 'portrait', width: 390, height: 844 },
  { name: 'landscape', width: 844, height: 390 },
] as const;

/** The blocks that make up each screen; no two of those present may sit on top of one another. */
const BLOCKS = [
  '.title-block', '.press-start', '.title-foot', '.calibrating',
  '.menu-head', '.menu-list', '.pilot', '.key-hints', '.menu-version',
  '.map-head', '.chart-card', '.back',
  '.hud-zone', '.hud-buttons', '.lab-readout', '.body-card', '.dock',
];

async function audit(page: Page) {
  return page.evaluate((blocks) => {
    const problems: string[] = [];
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const overlay = document.querySelector<HTMLElement>('.overlay');
    const scope: HTMLElement = overlay ?? document.querySelector<HTMLElement>('.world')!;
    const name = (el: Element) => `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}${el.textContent ? ` "${el.textContent.trim().slice(0, 28)}"` : ''}`;
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return false;
      for (let at: Element | null = el; at; at = at.parentElement) {
        const cs = getComputedStyle(at);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      }
      return true;
    };

    const root = document.scrollingElement!;
    if (root.scrollHeight > root.clientHeight + 1 || root.scrollWidth > root.clientWidth + 1) problems.push('the page scrolls');

    // every control can be reached: it is inside the screen (labels that follow a planet may leave it with the planet)
    for (const el of Array.from(scope.querySelectorAll<HTMLElement>('button, input, [role="tab"], [role="switch"]'))) {
      if (el.classList.contains('world-label') || !shown(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) problems.push(`outside the screen: ${name(el)} (${Math.round(r.left)},${Math.round(r.top)} – ${Math.round(r.right)},${Math.round(r.bottom)})`);
      else {
        // and nothing lies over it: a press in its middle reaches it
        const hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
        if (!el.contains(hit)) problems.push(`covered: ${name(el)} by ${hit ? name(hit) : 'nothing'}`);
      }
    }
    // nothing is cut off, because nothing can be scrolled
    for (const el of Array.from(scope.querySelectorAll<HTMLElement>('*'))) {
      if (el.closest('.zone-stage, .world-labels, svg') || !shown(el)) continue;
      if (el.clientWidth <= 1 && el.clientHeight <= 1) continue; // a heading kept for screen readers only
      const cs = getComputedStyle(el);
      if (cs.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1 && cs.textOverflow !== 'ellipsis') problems.push(`cut off sideways: ${name(el)} ${el.scrollWidth} > ${el.clientWidth}`);
      if (cs.overflowY !== 'visible' && el.scrollHeight > el.clientHeight + 1) problems.push(`cut off below: ${name(el)} ${el.scrollHeight} > ${el.clientHeight}`);
    }
    for (const el of Array.from(scope.querySelectorAll<HTMLElement>('p, h1, h2, h3, li, dt, dd, span, kbd'))) {
      if (el.closest('.world-labels') || !shown(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right > vw + 1 || r.bottom > vh + 1 || r.left < -1) problems.push(`text outside the screen: ${name(el)}`);
    }
    if (!overlay) {
      const present = blocks.flatMap((selector) => Array.from(document.querySelectorAll(selector)).filter(shown).map((el) => ({ selector, box: el.getBoundingClientRect() })));
      for (let i = 0; i < present.length; i++) {
        for (let j = i + 1; j < present.length; j++) {
          const a = present[i]!.box;
          const b = present[j]!.box;
          const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (x > 3 && y > 3) problems.push(`overlap: ${present[i]!.selector} and ${present[j]!.selector} (${Math.round(x)}×${Math.round(y)})`);
        }
      }
    }
    // warm or neutral colours only
    const props = ['color', 'background-color', 'background-image', 'border-top-color', 'border-bottom-color', 'border-left-color', 'outline-color', 'box-shadow', 'text-shadow', 'fill', 'stroke'];
    for (const el of Array.from(document.querySelectorAll('body, body *'))) {
      const cs = getComputedStyle(el);
      for (const p of props) {
        for (const match of cs.getPropertyValue(p).matchAll(/rgba?\(([^)]+)\)/g)) {
          const [r = 0, g = 0, b = 0, a = 1] = match[1]!.split(/[ ,/]+/).filter(Boolean).map(Number);
          const max = Math.max(r, g, b);
          const d = max - Math.min(r, g, b);
          if (a < 0.05 || max < 24 || d / max < 0.25) continue;
          const hue = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
          if (hue >= 75 && hue <= 270) problems.push(`cold colour: ${name(el)} ${p} ${match[0]}`);
        }
      }
    }
    return [...new Set(problems)];
  }, BLOCKS);
}

/** Look at one screen: keep a picture and collect what is wrong with it (all screens are reported together). */
async function look(page: Page, size: string, screen: string, found: string[]): Promise<void> {
  await page.waitForTimeout(700); // entrance animations
  await page.screenshot({ path: `test-results/hub/${size}-${screen}.png` });
  found.push(...(await audit(page)).map((p) => `[${screen}] ${p}`));
}

for (const viewport of VIEWPORTS) {
  test.describe(`Screens at ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test(`title, menu, chart and overlays fit, with nothing to scroll (${viewport.name})`, async ({ page }) => {
      test.setTimeout(180_000);
      const errors = collectErrors(page);
      const found: string[] = [];
      await page.goto('/');
      await expect(page.getByTestId('title-screen')).toBeVisible();
      await expect(page.locator('canvas.bh-canvas')).toHaveAttribute('data-ready', 'true', { timeout: 75_000 });
      await look(page, viewport.name, '01-title', found);

      await page.keyboard.press('Enter');
      await expect(page.getByTestId('main-menu')).toBeVisible();
      await look(page, viewport.name, '02-menu', found);

      await page.getByTestId('menu-chart').click();
      await expect(page.getByTestId('star-chart')).toBeVisible();
      await look(page, viewport.name, '03-chart', found);
      await page.keyboard.press('Escape');

      for (const [index, id] of (['missions', 'codex', 'settings', 'credits'] as const).entries()) {
        await page.getByTestId(`menu-${id}`).click();
        await expect(page.getByTestId(`${id}-screen`)).toBeVisible();
        await look(page, viewport.name, `0${4 + index}-${id}`, found);
        await page.keyboard.press('Escape');
        await expect(page.getByTestId(`${id}-screen`)).toHaveCount(0);
      }
      expect(found).toEqual([]);
      expect(errors.errors).toEqual([]);
    });

    test(`the places and their pause menu fit (${viewport.name})`, async ({ page }) => {
      test.setTimeout(240_000);
      const errors = collectErrors(page);
      const found: string[] = [];

      await page.goto('/?zone=solar');
      await expect(page.getByTestId('solar-zone')).toBeVisible();
      await look(page, viewport.name, '10-sol', found);
      await page.getByTestId('world-saturn').click();
      await expect(page.getByTestId('body-card')).toBeVisible();
      await page.waitForTimeout(2500); // the flight there
      await look(page, viewport.name, '11-sol-saturn', found);

      await page.goto('/?zone=gravity');
      await expect(page.getByTestId('gravity-zone')).toBeVisible();
      await look(page, viewport.name, '12-gravity', found);
      await page.getByTestId('open-menu').click();
      await expect(page.getByTestId('pause-menu')).toBeVisible();
      await look(page, viewport.name, '13-pause', found);

      await page.goto('/?zone=blackhole');
      await expect(page.locator('canvas.bh-canvas')).toHaveAttribute('data-ready', 'true', { timeout: 75_000 });
      await expect(page.getByTestId('open-menu')).toBeVisible();
      await look(page, viewport.name, '14-observatory', found);

      expect(found).toEqual([]);
      expect(errors.errors).toEqual([]);
    });
  });
}

test.describe('Playing', () => {
  test('the whole game can be driven from the keyboard, from the title to a place and back', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/?zone=menu');
    await page.getByTestId('menu-continue').focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByTestId('menu-chart')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('star-chart')).toBeVisible();

    await page.getByTestId('node-lab').click();
    await page.getByTestId('set-course').click();
    await expect(page.getByTestId('gravity-zone')).toBeVisible();
    await expect(page.getByTestId('warp')).toHaveCount(0);

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toHaveCount(0);
    await page.keyboard.press('j');
    await expect(page.getByTestId('codex-screen')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('codex-screen')).toHaveCount(0);
    await page.keyboard.press('m');
    await expect(page.getByTestId('star-chart')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('main-menu')).toBeVisible();
    // the game remembers where you were
    await expect(page.getByTestId('menu-continue')).toContainText('Set course for Gravity Lab');
    expect(errors.errors).toEqual([]);
  });

  test('an uncharted destination is shown as such and cannot be flown to', async ({ page }) => {
    await page.goto('/?zone=map');
    await page.getByRole('button', { name: /uncharted/i }).first().click();
    await expect(page.getByTestId('chart-card')).toContainText(/not been built/i);
    await expect(page.getByTestId('set-course')).toHaveCount(0);
  });

  test('Escape closes one thing at a time over the observatory', async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto('/?zone=blackhole');
    await expect(page.locator('canvas.bh-canvas')).toHaveAttribute('data-ready', 'true', { timeout: 75_000 });
    await page.getByTestId('settings').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('settings-popover')).toHaveCount(0);
    await expect(page.getByTestId('pause-menu')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toHaveCount(0);
  });

  test('progress is earned, kept across a reload, exported and erased', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/?zone=solar');
    await page.getByTestId('world-mars').click();
    await expect(page.getByTestId('toasts')).toContainText(/Rocky/i);
    await page.getByTestId('send-signal').click();
    await expect(page.getByTestId('signal')).toBeVisible();
    await expect(page.getByTestId('toasts')).toContainText(/Call home/i, { timeout: 30_000 });

    await page.goto('/?zone=menu');
    // the Sun and Kepler for arriving, rocky worlds for Mars, the speed of light for the signal
    await expect(page.getByTestId('pilot-card')).toContainText('1/14 objectives · 4/21 codex');

    await page.getByTestId('menu-settings').click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export save' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^singularity-save.*\.json$/);
    const stream = await file.createReadStream();
    let text = '';
    for await (const chunk of stream) text += chunk;
    expect(JSON.parse(text)).toMatchObject({ version: 1, completed: ['sol-signal'], visitedPlanets: ['mars'], lastZone: 'solar' });

    await page.getByTestId('reset-progress').click();
    await page.getByTestId('reset-confirm').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pilot-card')).toContainText('0 XP');
    await page.reload();
    await expect(page.getByTestId('pilot-card')).toContainText('0 XP');
    expect(errors.errors).toEqual([]);
  });

  test('a world launched into a lasting orbit completes the first Gravity Lab objective', async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto('/?zone=gravity&debug');
    await expect(page.getByTestId('gravity-zone')).toBeVisible();
    await page.getByTestId('lab-launch').click(); // the default: a circular orbit
    await page.getByRole('radio', { name: '4×' }).click();
    await expect(page.getByTestId('toasts')).toContainText(/lasting orbit/i, { timeout: 90_000 });
  });
});

test.describe('Sound', () => {
  test('every moment asks for its sound', async ({ page }) => {
    await page.goto('/?debug');
    await page.waitForFunction(() => window.__SINGULARITY_SOUND__ !== undefined);
    const history = () => page.evaluate(() => window.__SINGULARITY_SOUND__!.history.slice());
    await page.keyboard.press('Enter');
    await expect.poll(history).toContain('begin');
    expect(await history()).toContain('place:home');
    await page.getByTestId('menu-missions').click();
    await expect.poll(history).toContain('select'); // the press; the panel's own sound would only stack on it
    await expect(page.getByTestId('missions-screen')).toBeVisible();
    await page.waitForTimeout(200); // nobody is quicker than the gap inside which two interface sounds become one
    await page.keyboard.press('Escape');
    await expect.poll(history).toContain('close');
    await page.getByTestId('menu-chart').click();
    await page.getByTestId('node-sol').click();
    await page.getByTestId('set-course').click();
    await expect(page.getByTestId('solar-zone')).toBeVisible();
    await expect.poll(history).toEqual(expect.arrayContaining(['warp', 'place:solar', 'arrive']));
    await page.getByTestId('world-earth').click();
    await expect.poll(history).toEqual(expect.arrayContaining(['flyTo', 'world', 'discovery']));
    await page.getByTestId('time-play').click();
    await page.getByTestId('open-menu').click();
    await expect.poll(history).toEqual(expect.arrayContaining(['pause', 'muffle:on']));
    await page.waitForTimeout(200);
    await page.keyboard.press('Escape');
    await expect.poll(history).toEqual(expect.arrayContaining(['resume', 'muffle:off']));
  });

  test('every cue and every score can be heard and none of them clips', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/?zone=menu');
    const measured = await page.evaluate(async () => {
      const load = (path: string) => import(/* @vite-ignore */ path);
      const { createKit } = (await load('/src/audio/kit.ts')) as typeof import('../../src/audio/kit');
      const { CUES, playCue } = (await load('/src/audio/cues.ts')) as typeof import('../../src/audio/cues');
      const { createScene } = (await load('/src/audio/scenes.ts')) as typeof import('../../src/audio/scenes');
      const RATE = 24_000;
      const measure = (buffer: AudioBuffer) => {
        let peak = 0;
        let sum = 0;
        for (let c = 0; c < buffer.numberOfChannels; c++) {
          for (const v of buffer.getChannelData(c)) {
            peak = Math.max(peak, Math.abs(v));
            sum += v * v;
          }
        }
        return { peak, rms: Math.sqrt(sum / (buffer.length * buffer.numberOfChannels)) };
      };
      const cues: Record<string, { peak: number; rms: number }> = {};
      for (const cue of Object.keys(CUES) as Array<keyof typeof CUES>) {
        const ctx = new OfflineAudioContext(2, RATE * 4, RATE);
        playCue(createKit(ctx, ctx.destination), cue, 0.05, { pitch: cue === 'slider' || cue === 'timeRate' ? 0.5 : 440, level: 1 });
        cues[cue] = measure(await ctx.startRendering());
      }
      const scores: Record<string, { peak: number; rms: number }> = {};
      for (const place of ['home', 'blackhole', 'solar', 'gravity', 'flight'] as const) {
        const ctx = new OfflineAudioContext(2, RATE * 24, RATE);
        const kit = createKit(ctx, ctx.destination);
        const scene = createScene(place, kit, kit, 0);
        scene.react({ proximity: 1, spin: 1 });
        scene.schedule(24);
        scores[place] = measure(await ctx.startRendering());
      }
      return { cues, scores };
    });
    const table = (rows: Record<string, { peak: number; rms: number }>) => Object.entries(rows).map(([id, m]) => `${id} peak ${m.peak.toFixed(3)} rms ${m.rms.toFixed(4)}`);
    console.log([...table(measured.cues), ...table(measured.scores)].join('\n'));
    expect(Object.keys(measured.cues).length).toBeGreaterThan(40);
    for (const [id, m] of Object.entries(measured.cues)) {
      expect(m.peak, `${id} is audible`).toBeGreaterThan(0.015);
      expect(m.peak, `${id} does not clip`).toBeLessThan(0.98);
    }
    for (const [id, m] of Object.entries(measured.scores)) {
      expect(m.rms, `${id} is audible`).toBeGreaterThan(0.004);
      expect(m.peak, `${id} does not clip`).toBeLessThan(0.98);
    }
  });
});
