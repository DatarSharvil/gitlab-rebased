import { defineConfig } from '@playwright/test';
import { VISUAL_COMPARE, VISUAL_PORT } from './e2e/visual';

const CARDS = /og card/;

const ROTATE = /--rotate-prompt/;

const UPRIGHT = /--rotate-prompt|levels-end-screen--|levels-start-screen--|service-surface-storysurface--greeting$/;

const PHONE = { deviceScaleFactor: 3, isMobile: true, hasTouch: true };

export default defineConfig({
  testDir: 'e2e',
  testMatch: /visual_compare\.spec\.ts/,
  outputDir: `${VISUAL_COMPARE}/results`,
  snapshotPathTemplate: `${VISUAL_COMPARE}/expected/{projectName}/{arg}{ext}`,
  fullyParallel: true,
  // The shared runner has two vCPUs, and a shot spends most of its time waiting on the page.
  workers: process.env.CI ? 6 : undefined,
  forbidOnly: !!process.env.CI,
  reporter: [['dot']],
  updateSnapshots: 'none',
  expect: { toMatchSnapshot: { threshold: 0, maxDiffPixels: 0 } },
  use: {
    browserName: 'chromium',
    baseURL: `http://localhost:${VISUAL_PORT}`,
    reducedMotion: 'reduce',
    // Chromium on Linux antialiases text by whether its layer happens to be composited at that moment.
    launchOptions: { args: ['--disable-lcd-text'] },
  },
  projects: [
    { name: 'desktop', grepInvert: [CARDS, ROTATE], use: { viewport: { width: 1280, height: 720 } } },
    { name: 'phone', grepInvert: [CARDS, ROTATE], use: { viewport: { width: 852, height: 393 }, ...PHONE } },
    { name: 'portrait phone', grep: UPRIGHT, use: { viewport: { width: 393, height: 852 }, ...PHONE } },
    { name: 'cards', grep: CARDS },
    { name: 'fit', testMatch: /visual_end_screen_fit\.spec\.ts/ },
    { name: 'caption fit', testMatch: /visual_caption_(fit|still|wipe)\.spec\.ts/ },
  ],
  webServer: {
    command: `pnpm exec vite preview --outDir ${VISUAL_COMPARE} --port ${VISUAL_PORT} --strictPort`,
    port: VISUAL_PORT,
    reuseExistingServer: false,
  },
});
