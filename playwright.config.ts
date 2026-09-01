import { defineConfig } from '@playwright/test';

const port = 4321;

export default defineConfig({
  testDir: 'e2e',
  // tmp/ is already ignored by git, biome, eslint, prettier and vitest.
  outputDir: 'tmp/playwright',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['junit', { outputFile: 'tmp/playwright/junit.xml' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    browserName: 'chromium',
    viewport: { width: 1280, height: 720 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `pnpm astro:preview --port ${port}`,
    url: `http://localhost:${port}`,
    // Never reused, including locally: the preview server maps the output directory once at
    // boot, so an already-running one serves the build it started with and reports a stale
    // pass. It boots in milliseconds.
    reuseExistingServer: false,
  },
});
