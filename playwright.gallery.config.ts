import { defineConfig } from '@playwright/test';
import base from './playwright.config';

const servers = Array.isArray(base.webServer) ? base.webServer : [];

export default defineConfig({
  ...base,
  testMatch: /service_gallery\.spec\.ts/,
  outputDir: 'tmp/playwright-gallery',
  workers: 1,
  fullyParallel: false,
  reporter: [['dot']],
  projects: [{ name: 'gallery', use: { baseURL: 'http://localhost:4322', viewport: { width: 1280, height: 800 } } }],
  webServer: servers.filter(({ command }) => !command.includes('astro:preview')),
});
