import { defineConfig } from '@playwright/test';
import { config } from 'dotenv';
import { GATE_PASSWORD, GATED_PORT } from './e2e/gated';
import { INSTANCE_PORT, instanceUrl, THE_APPLICATION } from './e2e/instance';
import { databaseUrl } from './src/service/serving/store';

config({ quiet: true });

/** The published fork, served as files, and the service, which renders a report per request. */
const publishedPort = 4321;
const servicePort = 4322;

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  // tmp/ is already ignored by git, biome, eslint, prettier and vitest.
  outputDir: 'tmp/playwright',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['junit', { outputFile: 'tmp/playwright/junit.xml' }]] : [['dot']],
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
      testMatch:
        /(?:served_report|signing_in|own_report|gathering|publishing|server_gather|write_routes|security)\.spec\.ts/,
      use: { baseURL: `http://localhost:${servicePort}` },
    },
  ],
  webServer: [
    {
      command: `pnpm astro:preview --port ${publishedPort}`,
      url: `http://localhost:${publishedPort}`,
      // Astro's agent detection forks the preview server into a daemon and exits 0.
      env: { ASTRO_PREVIEW_BACKGROUND: '1' },
      // The preview server maps the output directory once, at boot.
      reuseExistingServer: false,
    },
    {
      command: 'pnpm exec tsx e2e/instance_stub.ts',
      port: INSTANCE_PORT,
      reuseExistingServer: false,
    },
    {
      command: 'pnpm store:seed && pnpm service:start',
      // Playwright reads the 404 a subject-less URL answers with as a server that never came up.
      port: servicePort,
      // Playwright replaces the environment rather than extending it, so the store is named here.
      env: {
        PORT: String(servicePort),
        REBASED_DATABASE_URL: databaseUrl(),
        REBASED_INSTANCE_URL: instanceUrl(),
        REBASED_OAUTH_CLIENT_ID: THE_APPLICATION,
        REBASED_PUBLISH_CHECK: 'on',
      },
      reuseExistingServer: false,
    },
    {
      command: 'pnpm service:start',
      port: GATED_PORT,
      env: { PORT: String(GATED_PORT), REBASED_DATABASE_URL: databaseUrl(), REBASED_GATE_PASSWORD: GATE_PASSWORD },
      reuseExistingServer: false,
    },
  ],
});
