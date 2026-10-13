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
  reporter: process.env.CI ? [['list'], ['junit', { outputFile: 'tmp/playwright/screenshots.xml' }]] : [['dot']],
  use: {
    browserName: 'chromium',
    viewport: { width: 1280, height: 720 },
    locale: 'en-US',
    timezoneId: 'UTC',
    baseURL: `http://localhost:${port}`,
  },
  projects: [{ name: 'screenshots' }],
  webServer: {
    // --ignore-lock stops Astro backgrounding the preview server when it detects an agent.
    command: `pnpm astro:preview --port ${port} --ignore-lock`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
});
