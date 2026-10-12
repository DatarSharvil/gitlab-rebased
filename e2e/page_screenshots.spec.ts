import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

const year = /GitLab Rebased (\d{4})/.exec(readFileSync(join(outDir, 'index.html'), 'utf8'))?.[1];
if (year === undefined) throw new Error(`${outDir}/index.html names no year — run \`pnpm astro:build\` first`);

const yearEnd = new Date(`${year}-12-31T12:00:00Z`);

interface Capture {
  name: string;
  file: string;
  prepare?: (page: Page) => Promise<unknown>;
}

const captures: Capture[] = [
  ...readdirSync(outDir)
    .filter((entry) => entry.endsWith('.html'))
    .sort()
    .map((file) => ({ name: file.replace(/\.html$/, ''), file })),
  {
    name: 'index-story',
    file: 'index.html',
    prepare: (page) => page.addInitScript(() => localStorage.setItem('gitlab-rebased-music-enabled', 'false')),
  },
];

const hydrated = () => document.querySelectorAll('astro-island[ssr]').length === 0;

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`in ${colorScheme} mode`, () => {
    test.use({ colorScheme });

    for (const { name, file, prepare } of captures) {
      test(`${name} looks as its baseline does`, async ({ page }) => {
        await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort());
        await page.clock.install({ time: yearEnd });
        await prepare?.(page);
        await page.goto(`/${file}`, { waitUntil: 'load' });
        await page.waitForFunction(hydrated);
        await expect(page.getByText('Laying out the graph…')).toHaveCount(0, { timeout: 30_000 });
        await page.evaluate(() => document.fonts.ready);

        const height = await page.evaluate(() => document.body.scrollHeight);
        await page.setViewportSize({ width: 1280, height });

        await page
          .locator('footer')
          .getByText(/^Last updated:/)
          .evaluateAll((stamps, stamp) => {
            for (const element of stamps) element.textContent = stamp;
          }, `Last updated: 12/31/${year}, 12:00:00 PM`);

        await expect(page).toHaveScreenshot(`${name}-${colorScheme}.png`, { animations: 'disabled', timeout: 30_000 });
      });
    }
  });
}
