import { defineConfig } from '@playwright/test';
import { INSTANCE_PORT, instanceUrl } from './e2e/instance';

/** The published fork, served as files, and the service, which renders a report per request. */
const publishedPort = 4321;
const servicePort = 4322;

export default defineConfig({
  testDir: 'e2e',
  // Comfortably over the 20s a page is given to settle, so a regression is reported by the
  // assertion that names the island rather than by Playwright's own timeout.
  timeout: 60_000,
  // tmp/ is already ignored by git, biome, eslint, prettier and vitest.
  outputDir: 'tmp/playwright',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['junit', { outputFile: 'tmp/playwright/junit.xml' }]] : [['list']],
  use: {
    browserName: 'chromium',
    viewport: { width: 1280, height: 720 },
    trace: 'retain-on-failure',
  },
  // A spec is addressed at one of the two, and says which by the origin its project gives it.
  projects: [
    { name: 'published', testMatch: /page_smoke\.spec\.ts/, use: { baseURL: `http://localhost:${publishedPort}` } },
    {
      name: 'service',
      testMatch: /(?:served_report|signing_in|own_report|gathering|publishing|server_gather)\.spec\.ts/,
      use: { baseURL: `http://localhost:${servicePort}` },
    },
  ],
  webServer: [
    {
      command: `pnpm astro:preview --port ${publishedPort}`,
      url: `http://localhost:${publishedPort}`,
      // Opts out of astro's agent detection, which forks the preview server into a background
      // daemon and exits 0 — which Playwright reads as the server dying on boot. Any non-empty
      // value means "the caller decided", and no --background flag means foreground.
      env: { ASTRO_PREVIEW_BACKGROUND: '1' },
      // Never reused, including locally: the preview server maps the output directory once at
      // boot, so an already-running one serves the build it started with and reports a stale
      // pass. It boots in milliseconds.
      reuseExistingServer: false,
    },
    {
      // The service asks it who an authorisation belongs to before it renders, and that request is
      // the server's rather than the browser's — so it reaches the network, and a spec that stubbed
      // only the browser's would prove a page nobody was identified for.
      command: 'pnpm exec tsx e2e/instance_stub.ts',
      port: INSTANCE_PORT,
      reuseExistingServer: false,
    },
    {
      // The service answers out of a store rather than off the disk, and nothing else fills one:
      // the seed is fixed, so these are the same reports on every run.
      command: 'pnpm store:seed && pnpm service:start',
      // The port rather than a URL: every route the service has takes a subject, and Playwright
      // reads the 404 the wrong one answers with as a server that never came up.
      port: servicePort,
      env: {
        PORT: String(servicePort),
        REBASED_INSTANCE_URL: instanceUrl(),
        REBASED_OAUTH_CLIENT_ID: 'a-smoke-run',
      },
      reuseExistingServer: false,
    },
  ],
});
