import { defineConfig } from '@playwright/test';

/**
 * Release checks run against the production build, not the dev server: `tests/release/build.ts` builds it once and the
 * tests serve `dist/` themselves, below a sub-path as GitHub Pages does. Same browsers as the main suite (PW_CHANNEL).
 */
const channel = process.env['PW_CHANNEL'] ?? 'msedge';

export default defineConfig({
  testDir: 'tests/release',
  globalSetup: './tests/release/build.ts',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    channel: channel === 'chromium' ? undefined : channel,
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
});
