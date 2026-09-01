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
  } catch {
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
  width: number;
  height: number;
}

function surveyIslands(): Island[] {
  return [...document.querySelectorAll('astro-island')].map((island) => {
    let width = 0;
    let height = 0;

    for (const child of [...island.children]) {
      const box = child.getBoundingClientRect();
      width = Math.max(width, box.width);
      height = Math.max(height, box.height);
    }

    return {
      name: island.getAttribute('component-url')?.split('/').pop()?.split('.')[0] ?? '(unnamed)',
      client: island.getAttribute('client') ?? '(none)',
      children: island.childElementCount,
      width,
      height,
    };
  });
}

function everyIslandSettled(): boolean {
  return [...document.querySelectorAll('astro-island')].every((island) => {
    if (island.childElementCount === 0) return false;
    if (island.getAttribute('client') !== 'only') return true;

    return [...island.children].some((child) => {
      const box = child.getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    });
  });
}

test.describe('every published page', () => {
  for (const file of publishedPages) {
    test(`${file} hydrates without a browser error`, async ({ page, baseURL }) => {
      const problems: string[] = [];
      const isOurs = (url: string) => url.startsWith(baseURL ?? '');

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
      // An island that throws never settles, so this wait is expected to expire on a
      // regression. The assertions below are what name the offender.
      await page.waitForFunction(everyIslandSettled, undefined, { timeout: 20_000 }).catch(() => undefined);

      const rendered = await page.evaluate(() => document.body.getBoundingClientRect().height);
      const islands = await page.evaluate(surveyIslands);
      const empty = islands.filter((island) => island.children === 0).map((island) => island.name);
      // Only client:only islands are sized: NavBar's mobile MusicControl is a client:load
      // island that is correctly zero-sized at this viewport.
      const unpainted = islands
        .filter((island) => island.client === 'only' && island.width === 0 && island.height === 0)
        .map((island) => island.name);

      expect.soft(rendered, `${file} laid out nothing`).toBeGreaterThan(0);
      expect.soft(empty, 'islands that rendered nothing').toEqual([]);
      expect.soft(unpainted, 'client:only islands with no painted area').toEqual([]);
      expect(problems, `browser errors on ${file}`).toEqual([]);
    });
  }
});
