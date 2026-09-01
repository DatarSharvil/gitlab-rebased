import { readdirSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

// Read the output rather than src/pages/, so nested routes and anything getStaticPaths emits
// are covered without this file having to know how build.format maps a route to a file.
function findPublishedPages(): string[] {
  let entries: string[];

  try {
    entries = readdirSync(outDir, { recursive: true, encoding: 'utf8' });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    throw new Error(`${outDir} does not exist — run \`pnpm astro:build\` first`);
  }

  const pages = entries
    .filter((entry) => entry.endsWith('.html'))
    .map((entry) => entry.split(sep).join('/'))
    .sort();

  if (pages.length === 0) throw new Error(`no .html under ${outDir} — run \`pnpm astro:build\` first`);
  return pages;
}

const publishedPages = findPublishedPages();

interface Island {
  name: string;
  client: string;
  children: number;
  painted: boolean;
}

// Runs in the browser, so it stands alone — it cannot call anything defined out here.
function surveyIslands(): Island[] {
  return [...document.querySelectorAll('astro-island')].map((island) => ({
    name: island.getAttribute('component-url')?.split('/').pop()?.split('.')[0] ?? '(unnamed)',
    client: island.getAttribute('client') ?? '(none)',
    children: island.childElementCount,
    // Both dimensions on one child: something 600 wide and 0 high covers no area.
    painted: [...island.children].some((child) => {
      const box = child.getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    }),
  }));
}

const unsettled = (islands: Island[]) =>
  islands.filter((island) => island.children === 0 || (island.client === 'only' && !island.painted));

test.describe('every published page', () => {
  for (const file of publishedPages) {
    test(`${file} hydrates without a browser error`, async ({ page, baseURL }) => {
      // Every same-origin judgement below rests on this, and both defaults are wrong: an
      // empty prefix claims every third-party host, and a closed one silently drops a check.
      if (baseURL === undefined) throw new Error('playwright.config.ts must set use.baseURL');

      const problems: string[] = [];
      const isOurs = (url: string) => url.startsWith(baseURL);

      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(`console.error: ${message.text()}`);
      });
      page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
      // Fixture and real data both carry avatar URLs on the instance's own host. Those are
      // unreachable from CI and are not this project's code, so only our own origin counts.
      page.on('requestfailed', (request) => {
        if (isOurs(request.url())) problems.push(`request failed: ${request.url()}`);
      });
      page.on('response', (response) => {
        if (isOurs(response.url()) && response.status() >= 400) {
          problems.push(`HTTP ${response.status()}: ${response.url()}`);
        }
      });

      await page.goto(`/${file}`, { waitUntil: 'load' });
      // An island that throws never settles, so this poll is expected to expire on a
      // regression. The assertions below are what name the offender.
      await expect
        .poll(async () => unsettled(await page.evaluate(surveyIslands)).length, { timeout: 20_000 })
        .toBe(0)
        .catch(() => undefined);

      const rendered = await page.evaluate(() => document.body.getBoundingClientRect().height);
      const islands = await page.evaluate(surveyIslands);
      const empty = islands.filter((island) => island.children === 0).map((island) => island.name);
      // Only client:only islands are required to paint: NavBar's mobile MusicControl is a
      // client:load island that is correctly collapsed at this viewport.
      const unpainted = islands
        .filter((island) => island.client === 'only' && !island.painted)
        .map((island) => island.name);

      expect.soft(rendered, `${file} laid out nothing`).toBeGreaterThan(0);
      expect.soft(empty, 'islands that rendered nothing').toEqual([]);
      expect.soft(unpainted, 'client:only islands with no painted area').toEqual([]);
      expect(problems, `browser errors on ${file}`).toEqual([]);
    });
  }
});
