import { readdirSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

// Read the output rather than src/web/pages/, so nested routes and anything getStaticPaths emits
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

interface Watchers {
  documentElement: number;
  resize: number;
}

// Runs before the page's own scripts, so it stands alone and sees every registration. It counts
// what is watching now rather than what ever watched: the nav swaps the document instead of
// reloading it, so a watch made by one page's islands is still there to be counted on the next.
function countWatchers(): void {
  const counts: Watchers = { documentElement: 0, resize: 0 };
  Reflect.set(window, 'watchers', counts);

  const observing = new WeakSet<MutationObserver>();
  const { observe, disconnect } = MutationObserver.prototype;
  MutationObserver.prototype.observe = function (target, options) {
    if (target === document.documentElement && !observing.has(this)) {
      observing.add(this);
      counts.documentElement += 1;
    }
    return observe.call(this, target, options);
  };
  MutationObserver.prototype.disconnect = function () {
    if (observing.delete(this)) counts.documentElement -= 1;
    return disconnect.call(this);
  };

  // By identity, so a listener removed twice, or one never added, cannot drive the count negative.
  const listening = new Set<unknown>();
  const { addEventListener, removeEventListener } = EventTarget.prototype;
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    if (this === window && type === 'resize') listening.add(listener);
    counts.resize = listening.size;
    return addEventListener.call(this, type, listener, options);
  };
  EventTarget.prototype.removeEventListener = function (type, listener, options) {
    if (this === window && type === 'resize') listening.delete(listener);
    counts.resize = listening.size;
    return removeEventListener.call(this, type, listener, options);
  };
}

const readWatchers = () => Reflect.get(window, 'watchers') as Watchers;

const navLinks = () => [
  ...new Set([...document.querySelectorAll('a[data-astro-prefetch]')].map((link) => link.getAttribute('href') ?? '')),
];

// A real click is intercepted by the transition animation and by any overlay an island puts up, and
// neither is what this is testing. Waits for the swap from inside the page, because `page.url()`
// changes when the history entry is pushed rather than when the new document is in place.
const followNavLink = (href: string) =>
  new Promise<boolean>((resolve) => {
    const done = setTimeout(() => resolve(false), 15_000);
    document.addEventListener(
      'astro:page-load',
      () => {
        clearTimeout(done);
        resolve(true);
      },
      { once: true },
    );
    document.querySelector<HTMLAnchorElement>(`a[data-astro-prefetch][href="${href}"]`)?.click();
  });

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

  // The story opens on a modal covering the viewport, and the navbar is drawn above it: a reader
  // who has not answered the prompt can still leave the story, and the same chrome carries the
  // year and the sign-in on a served page. A real click rather than a scripted one, because what
  // this is about is what the pointer reaches.
  test('leaves the story by the navbar, the prompt it opens on still up', async ({ page }) => {
    await page.goto('/index.html', { waitUntil: 'load' });

    await expect(page.getByRole('button', { name: /No thanks/i })).toBeVisible();
    await page.getByRole('link', { name: 'Stats' }).first().click();

    await expect(page).toHaveURL(/stats/);
  });

  // Two ways to end up back where `useDarkMode` started, neither visible in the source: a bundler
  // that inlines it into each island's chunk gives every island a private copy, and an island that
  // does not release its watch on the way out leaves it behind. Both cost one page load to see,
  // so they share a test.
  test('watches the document and the window once, however many islands and navigations', async ({ page }) => {
    test.setTimeout(120_000);
    const counted: (Watchers & { at: string })[] = [];

    await page.addInitScript(countWatchers);

    const settle = () =>
      expect
        .poll(async () => unsettled(await page.evaluate(surveyIslands)).length, { timeout: 10_000 })
        .toBe(0)
        .catch(() => undefined);

    for (const file of publishedPages) {
      await page.goto(`/${file}`, { waitUntil: 'load' });
      await settle();
      counted.push({ at: file, ...(await page.evaluate(readWatchers)) });
    }

    const links = await page.evaluate(navLinks);
    const followed: string[] = [];
    for (const href of links) {
      if (!(await page.evaluate(followNavLink, href))) break;
      await settle();
      followed.push(href);
      counted.push({ at: `→ ${href}`, ...(await page.evaluate(readWatchers)) });
    }

    // A page with no component that reads either watches nothing, so a cap is what is asserted.
    expect.soft(counted.filter(({ documentElement }) => documentElement > 1)).toEqual([]);
    expect.soft(counted.filter(({ resize }) => resize > 1)).toEqual([]);
    // Both caps pass an instrument stuck at zero, and the navigations pass a swap that never
    // happened.
    expect.soft(followed, 'nav links followed').toEqual(links);
    expect.soft(links.length).toBeGreaterThan(2);
    expect(counted.some(({ documentElement, resize }) => documentElement === 1 && resize === 1)).toBe(true);
  });
});
