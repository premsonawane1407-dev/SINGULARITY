import { defineConfig } from '@playwright/test';

/**
 * Browser tests drive the *installed* Edge (or Chrome) so nothing has to be downloaded
 * (decision P-04). Override with PW_CHANNEL=chrome, or PW_CHANNEL=chromium after
 * `npx playwright install chromium`.
 *
 * WebGL runs on the real GPU when the browser allows it; the tests print the renderer string
 * and tolerate software rendering (SwiftShader) by using small viewports.
 */
const channel = process.env['PW_CHANNEL'] ?? 'msedge';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    baseURL: 'http://127.0.0.1:5173',
    channel: channel === 'chromium' ? undefined : channel,
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
