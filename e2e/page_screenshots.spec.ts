import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import { DEMO_USERNAME } from '~/cli/fixtures/world';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

const year = 2026;
const files = readdirSync(outDir)
  .filter((entry) => entry.endsWith('.html'))
  .sort();

const fixtureTitle = `GitLab Rebased ${year} - @${DEMO_USERNAME}`;
const notTheFixtures = files.filter(
  (file) => /<title>([^<]*)<\/title>/.exec(readFileSync(join(outDir, file), 'utf8'))?.[1] !== fixtureTitle,
);

if (files.length === 0 || notTheFixtures.length > 0) {
  throw new Error(
    `public/ is not the build of the ${DEMO_USERNAME} ${year} fixtures the baselines show (${notTheFixtures.join(', ') || 'no pages'}), and a real subject's pages must never become baselines: run \`pnpm fixtures:generate --includePrivate -y ${year} && pnpm astro:build\` first.`,
  );
}

const yearEnd = new Date(`${year}-12-31T12:00:00Z`);

const hydrated = () => document.querySelectorAll('astro-island[ssr]').length === 0;

const skeletonsGone = () =>
  [...document.querySelectorAll('.animate-pulse')].every((element) => element.childElementCount === 0);

async function settledHeight(page: Page): Promise<number> {
  let last = -1;

  await expect
    .poll(
      async () => {
        const height = await page.evaluate(() => document.body.scrollHeight);
        const settled = height === last;
        last = height;
        return settled;
      },
      { intervals: [500], timeout: 10_000 },
    )
    .toBe(true);
  return last;
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`in ${colorScheme} mode`, () => {
    test.use({ colorScheme });

    for (const file of files) {
      const name = file.replace(/\.html$/, '');
      test(`${name} looks as its baseline does`, async ({ page }) => {
        await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort());
        await page.clock.install({ time: yearEnd });
        await page.goto(`/${file}`, { waitUntil: 'load' });
        await page.waitForFunction(hydrated);
        await expect(page.getByText('Laying out the graph…')).toHaveCount(0, { timeout: 30_000 });
        await page.waitForFunction(skeletonsGone);
        await page.evaluate(() => document.fonts.ready);
        await page.setViewportSize({ width: 1280, height: await settledHeight(page) });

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
