import { defineConfig } from '@playwright/test';

const port = 4326;

export default defineConfig({
  testDir: 'e2e',
  testMatch: /page_screenshots\.spec\.ts/,
  snapshotPathTemplate: 'e2e/screenshots/{arg}{ext}',
  timeout: 60_000,
  outputDir: 'tmp/playwright/screenshots',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list']] : [['dot']],
  use: {
    browserName: 'chromium',
    viewport: { width: 1280, height: 720 },
    locale: 'en-US',
    timezoneId: 'UTC',
    baseURL: `http://localhost:${port}`,
  },
  projects: [{ name: 'screenshots' }],
  webServer: {
    command: `pnpm astro:preview --port ${port} --ignore-lock`,
    url: `http://localhost:${port}`,
    // Astro's agent detection forks the preview server into a daemon and exits 0.
    env: { ASTRO_PREVIEW_BACKGROUND: '1' },
    reuseExistingServer: false,
  },
});
