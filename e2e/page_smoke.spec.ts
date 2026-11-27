import { readdirSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { MEASURED, type Measured } from '~/web/components/measure';
import { JOURNEY_NAMES } from '~/web/index/runPlan';
import { ARCHETYPE_EMBLEM, GATE_FIELD } from '~/web/layouts/sharedElements';
import { markLoaded, nextHop, notReloaded } from './hops';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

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

const actionBar = (page: Page) => page.locator('#action-bar');

const backdrop = (page: Page) => page.locator('#gate-backdrop');

const HOME_PAGE_LINKS = ['Your years', 'Gather another year…', 'Gather your own year'];

// The dashboard cards are client:only islands, which mount after load.
const filterButtons = (page: Page) => page.getByRole('button', { name: 'Filter', exact: true });

interface Island {
  name: string;
  client: string;
  children: number;
  painted: boolean;
}

function surveyIslands(): Island[] {
  return [...document.querySelectorAll('astro-island')].map((island) => ({
    name: island.getAttribute('component-url')?.split('/').pop()?.split('.')[0] ?? '(unnamed)',
    client: island.getAttribute('client') ?? '(none)',
    children: island.childElementCount,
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

function probeGlUtilities() {
  const styled = (className: string, style: string) => {
    const element = document.createElement('div');
    element.className = className;
    element.setAttribute('style', style);
    document.body.append(element);
    const { paddingTop, backgroundColor } = getComputedStyle(element);
    element.remove();
    return { paddingTop, backgroundColor };
  };
  const defaultBackground = () =>
    getComputedStyle(document.documentElement).getPropertyValue('--gl-background-color-default').trim();

  const utility = styled('gl-p-5 gl-bg-subtle', '');
  const token = styled('', 'padding: var(--gl-spacing-scale-5); background-color: var(--gl-background-color-subtle)');
  const { classList } = document.documentElement;
  const wasDark = classList.contains('gl-dark');
  classList.remove('gl-dark');
  const lightToken = defaultBackground();
  classList.add('gl-dark');
  const darkToken = defaultBackground();
  classList.toggle('gl-dark', wasDark);

  return { utility, token, lightToken, darkToken };
}

const readWatchers = () => Reflect.get(window, 'watchers') as Watchers;

const navLinks = () => [
  ...new Set([...document.querySelectorAll('a[data-astro-prefetch]')].map((link) => link.getAttribute('href') ?? '')),
];

// `page.url()` changes when the history entry is pushed rather than when the new document is in place.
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
      if (baseURL === undefined) throw new Error('playwright.config.ts must set use.baseURL');

      const problems: string[] = [];
      const isOurs = (url: string) => url.startsWith(baseURL);

      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(`console.error: ${message.text()}`);
      });
      page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
      page.on('requestfailed', (request) => {
        if (isOurs(request.url())) problems.push(`request failed: ${request.url()}`);
      });
      page.on('response', (response) => {
        if (isOurs(response.url()) && response.status() >= 400) {
          problems.push(`HTTP ${response.status()}: ${response.url()}`);
        }
      });

      await page.goto(`/${file}`, { waitUntil: 'load' });
      await expect
        .poll(async () => unsettled(await page.evaluate(surveyIslands)).length, { timeout: 20_000 })
        .toBe(0)
        .catch(() => undefined);

      const rendered = await page.evaluate(() => document.body.getBoundingClientRect().height);
      const islands = await page.evaluate(surveyIslands);
      const empty = islands.filter((island) => island.children === 0).map((island) => island.name);
      const unpainted = islands
        .filter((island) => island.client === 'only' && !island.painted)
        .map((island) => island.name);

      expect.soft(rendered, `${file} laid out nothing`).toBeGreaterThan(0);
      expect.soft(empty, 'islands that rendered nothing').toEqual([]);
      expect.soft(unpainted, 'client:only islands with no painted area').toEqual([]);
      expect(problems, `browser errors on ${file}`).toEqual([]);
    });

    test(`${file} offers none of the links to the home page, which only the service serves`, async ({ page }) => {
      await page.goto(`/${file}`, { waitUntil: 'load' });
      await expect.poll(async () => unsettled(await page.evaluate(surveyIslands)).length).toBe(0);

      for (const name of HOME_PAGE_LINKS)
        await expect(page.getByRole('link', { name, includeHidden: true })).toHaveCount(0);
    });
  }

  test('styles a gl- utility with the value of the GitLab token it names, light and dark', async ({ page }) => {
    const resolved: ({ file: string } & ReturnType<typeof probeGlUtilities>)[] = [];

    for (const file of publishedPages) {
      await page.goto(`/${file}`, { waitUntil: 'load' });
      resolved.push({ file, ...(await page.evaluate(probeGlUtilities)) });
    }

    for (const { file, utility, token, lightToken, darkToken } of resolved) {
      expect.soft(utility, `${file}: gl-p-5 gl-bg-subtle`).toEqual(token);
      expect.soft(lightToken, `${file}: --gl-background-color-default on :root`).not.toBe('');
      expect.soft(darkToken, `${file}: --gl-background-color-default under .gl-dark`).not.toBe(lightToken);
    }
  });

  test.describe('the theme', () => {
    const glDark = (page: Page) => page.evaluate(() => document.documentElement.classList.contains('gl-dark'));
    const defaultBackground = (page: Page) =>
      page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--gl-background-color-default').trim(),
      );
    const toggle = (page: Page) => page.getByRole('button', { name: /^Switch to (light|dark) mode$/ });

    test('switches the GitLab tokens with gl-dark from the toggle, and keeps the choice over a reload', async ({
      page,
    }) => {
      await page.goto('/dashboard.html', { waitUntil: 'load' });
      const dark = await defaultBackground(page);

      await toggle(page).click();
      expect(await glDark(page), 'gl-dark once toggled').toBe(false);
      expect(await defaultBackground(page), '--gl-background-color-default once toggled').not.toBe(dark);

      await page.reload({ waitUntil: 'load' });
      expect(await glDark(page), 'gl-dark after a reload').toBe(false);

      await toggle(page).click();
      expect(await glDark(page), 'gl-dark once toggled back').toBe(true);
      expect(await defaultBackground(page), '--gl-background-color-default once toggled back').toBe(dark);

      await page.reload({ waitUntil: 'load' });
      expect(await glDark(page), 'gl-dark after the second reload').toBe(true);
    });

    test('stands the dashboard on a still of the gate field, drawn as an image', async ({ page }) => {
      await page.goto('/dashboard.html', { waitUntil: 'load' });

      await expect(backdrop(page)).toBeVisible();
      await expect(backdrop(page)).toHaveCSS('background-image', /^url\("blob:/);
    });

    test('draws no backdrop in light mode', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('theme', 'light'));
      await page.goto('/dashboard.html', { waitUntil: 'load' });

      await expect(backdrop(page)).toBeHidden();
    });

    test.describe('with forced colours', () => {
      test.use({ forcedColors: 'active' });

      test('draws no backdrop', async ({ page }) => {
        await page.goto('/dashboard.html', { waitUntil: 'load' });

        expect(await glDark(page)).toBe(true);
        await expect(backdrop(page)).toBeHidden();
      });
    });

    for (const colorScheme of ['light', 'dark'] as const) {
      test.describe(`on a machine that asks for ${colorScheme}`, () => {
        test.use({ colorScheme });

        test('opens dark, no choice being stored, as the run does', async ({ page }) => {
          await page.goto('/dashboard.html', { waitUntil: 'load' });

          expect(await glDark(page), `gl-dark on a machine asking for ${colorScheme}`).toBe(true);
        });

        test('paints no canvas behind the title, only the charts’ and the emblems’ own', async ({ page }) => {
          await page.goto('/dashboard.html', { waitUntil: 'load' });
          await expect
            .poll(async () => unsettled(await page.evaluate(surveyIslands)).length, { timeout: 20_000 })
            .toBe(0);

          expect(
            await page.locator('canvas:not([_echarts_instance_] canvas, .emblem canvas, .tiles canvas)').count(),
          ).toBe(0);
          await expect(page.locator('.emblem canvas, .tiles canvas')).toHaveCount(7);
        });
      });
    }
  });

  test('builds the reader’s emblem in the dashboard hero, then holds it still within five seconds', async ({
    page,
  }) => {
    await page.goto('/dashboard.html', { waitUntil: 'load' });
    const emblem = page.locator('.emblem canvas');
    const frame = () => emblem.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());

    await expect(page.locator('.emblem .sweep')).toHaveCount(1);
    const building = await frame();
    await page.waitForTimeout(400);
    expect(await frame(), 'the emblem drew no frame while it built').not.toBe(building);

    await page.waitForTimeout(6_000);
    const held = await frame();
    await page.waitForTimeout(400);
    expect(await frame(), 'the emblem was still moving after five seconds').toBe(held);
  });

  test('names the subject it published in the action bar, linking their GitLab profile', async ({ page }) => {
    await page.goto('/dashboard.html', { waitUntil: 'load' });

    const subject = /@(\S+)$/.exec(await page.title())?.[1];
    const profile = actionBar(page).getByRole('link', { name: / on GitLab$/ });

    expect(subject, 'the page title names no subject').toBeTruthy();
    await expect(profile).toHaveAttribute('href', new RegExp(`/${subject}$`));
    await expect(profile).toHaveAttribute('target', '_blank');
    await expect(profile).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Sign in with GitLab' })).toBeHidden();
  });

  test('marks the dashboard as the page being read in its action bar, which leads back to the story', async ({
    page,
  }) => {
    await page.goto('/dashboard.html', { waitUntil: 'load' });

    await expect(actionBar(page).locator('[aria-current="page"]')).toHaveCount(1);
    await expect(actionBar(page).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
    await expect(actionBar(page).getByRole('link', { name: 'Rebased story' })).toBeVisible();
  });

  test('puts no action bar over the story, whose menu and card lead on instead', async ({ page }) => {
    await page.goto('/index.html', { waitUntil: 'load' });
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();

    await expect(actionBar(page)).toHaveCount(0);
  });

  for (const width of [320, 1440]) {
    test.describe(`at ${width}px wide`, () => {
      test.use({ viewport: { width, height: 800 } });

      test('floats four 32px buttons at the top centre, the page scrolling under them and no wider', async ({
        page,
      }) => {
        await page.goto('/dashboard.html', { waitUntil: 'load' });
        const bar = actionBar(page);
        const buttons = bar.locator(':scope > a, :scope > button');

        await expect(buttons).toHaveCount(4);
        for (const button of await buttons.all()) {
          expect(await button.boundingBox()).toMatchObject({ width: 32, height: 32 });
        }

        const box = await bar.boundingBox();
        expect(box?.y).toBe(16);
        expect(Math.abs((box?.x ?? 0) + (box?.width ?? 0) / 2 - width / 2)).toBeLessThanOrEqual(1);

        await expect(filterButtons(page)).toHaveCount(6);
        await page.mouse.move(width / 2, 400);
        await page.mouse.wheel(0, 600);
        await expect.poll(() => page.evaluate(() => document.body.scrollTop)).toBeGreaterThan(0);
        expect((await bar.boundingBox())?.y).toBe(16);
        expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width);
      });
    });
  }

  test.describe('the run', () => {
    test.use({ reducedMotion: 'reduce' });

    const menu = (page: Page) => page.getByRole('navigation', { name: 'Main menu' });

    // The fixture year is on the code route, with a merge and a collaboration.
    const OTHER_ROUTE = JOURNEY_NAMES.collaboration;
    const journeysMenu = (page: Page) => page.getByRole('navigation', { name: 'Other journeys' });

    const started = async (page: Page) => {
      await page.goto('/index.html', { waitUntil: 'load' });
      await page.getByRole('button', { name: 'Start', exact: true }).press('Enter');
      await expect(page.getByRole('button', { name: 'Skip level', exact: true })).toBeVisible();
    };

    const playedToTheCard = async (page: Page) => {
      await started(page);
      const skip = page.getByRole('button', { name: 'Skip level', exact: true });
      const level = page.locator('.caption .eyebrow i');
      const total = Number(/\/\s*(\d+)/.exec((await page.locator('.hud .top-right').textContent()) ?? '')?.[1]);
      expect(total, 'the HUD names how many levels are shown').toBeGreaterThan(1);

      for (let at = 2; at <= total; at += 1) {
        const next = String(at).padStart(2, '0');
        await expect(async () => {
          await expect(page.locator('.story-run')).not.toContainClass('wiping');
          if ((await level.textContent()) !== next) await skip.click();
          await expect(level).toHaveText(next);
        }).toPass();
      }
      await expect(async () => {
        if (await skip.isVisible()) await skip.click({ timeout: 1_000 });
        await expect(page.getByRole('button', { name: 'Main menu' })).toBeVisible({ timeout: 1_000 });
      }).toPass({ timeout: 20_000 });
    };

    const documentScroll = (page: Page) =>
      page.evaluate(() => Math.max(document.scrollingElement?.scrollTop ?? 0, document.body.scrollTop));

    // The service's cookie preferences button is in the foot slot, which a published page leaves empty.
    const footBelowTheStory = (page: Page) =>
      page.evaluate(() =>
        document.body.append(Object.assign(document.createElement('div'), { style: 'height: 40px' })),
      );

    const wheelAt = async (page: Page, x: number, y: number) => {
      await page.mouse.move(x, y);
      await page.mouse.wheel(0, 3_000);
      await page.waitForTimeout(200);
    };

    test.describe('on a screen shorter than Level select', () => {
      test.use({ viewport: { width: 1280, height: 600 } });

      test('scrolls the list on its own, and neither the menu nor the page past its end', async ({ page }) => {
        await page.goto('/index.html#card', { waitUntil: 'load' });
        await footBelowTheStory(page);
        await page.getByRole('button', { name: 'Main menu' }).click();
        await menu(page).getByRole('button', { name: 'Level select' }).click();
        const list = page.locator('.gmenu-list');
        const screen = page.locator('.start-screen');
        const scrolled = (scroller: typeof list) => scroller.evaluate((element) => element.scrollTop);

        await page.keyboard.press('End');
        expect(await scrolled(list), 'the list scrolled to its last row').toBeGreaterThan(0);
        expect(await documentScroll(page), 'the page scrolled to the last row').toBe(0);

        const box = (await list.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
        const menuAt = await scrolled(screen);
        await wheelAt(page, box.x + box.width / 2, box.y + box.height / 2);
        await wheelAt(page, box.x + box.width / 2, box.y + box.height / 2);
        expect(await scrolled(screen), 'the menu scrolled past the list’s end').toBe(menuAt);
        expect(await documentScroll(page), 'the page scrolled past the list’s end').toBe(0);

        await wheelAt(page, 40, 300);
        await wheelAt(page, 40, 300);
        await page.keyboard.press('PageDown');
        expect(await documentScroll(page), 'the page scrolled beside the list').toBe(0);
        expect((await page.locator('.story-run').boundingBox())?.y, 'the story moved up the screen').toBe(0);
      });
    });

    test('keeps the page still on the main menu and the card, whatever scrolls them', async ({ page }) => {
      await page.goto('/index.html#card', { waitUntil: 'load' });
      await footBelowTheStory(page);
      await expect(page.getByRole('button', { name: 'Main menu' })).toBeVisible();

      await wheelAt(page, 640, 360);
      await page.keyboard.press('End');
      expect(await documentScroll(page), 'the card scrolled the page').toBe(0);

      await page.getByRole('button', { name: 'Main menu' }).click();
      await wheelAt(page, 640, 360);
      await wheelAt(page, 40, 360);
      expect(await documentScroll(page), 'the main menu scrolled the page').toBe(0);
    });

    test('moves only the game on ↓, the paging keys and the wheel during a level', async ({ page }) => {
      await started(page);
      await footBelowTheStory(page);
      await page.mouse.click(640, 200);

      for (const key of ['ArrowDown', 'PageDown', 'End', 'Space']) await page.keyboard.press(key);
      await wheelAt(page, 640, 360);

      expect(await documentScroll(page)).toBe(0);
    });

    test('opens on a start screen with Start focused, and only the dashboard beside it before the card', async ({
      page,
    }) => {
      await page.goto('/index.html', { waitUntil: 'load' });

      await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeFocused();
      await expect(menu(page).locator('[data-item]')).toHaveText(['Start', 'Other journeys', 'Dashboard']);
      await expect(page.getByRole('button', { name: 'Skip level', exact: true })).toBeHidden();
      const { violations } = await new AxeBuilder({ page }).include('.start-screen').analyze();
      expect(violations.flatMap(({ id, nodes }) => nodes.map(({ html }) => `${id}: ${html}`))).toEqual([]);
    });

    test('switches to the other route through Other journeys, then offers the one it left', async ({ page }) => {
      await page.goto('/index.html', { waitUntil: 'load' });
      await menu(page).getByRole('button', { name: 'Other journeys', exact: true }).click();

      await expect(journeysMenu(page).locator('[data-item]')).toHaveText(['Back', OTHER_ROUTE]);
      await expect(journeysMenu(page).getByRole('button', { name: OTHER_ROUTE, exact: true })).toBeFocused();
      const { violations } = await new AxeBuilder({ page }).include('.start-screen').analyze();
      expect(violations.flatMap(({ id, nodes }) => nodes.map(({ html }) => `${id}: ${html}`))).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(menu(page).getByRole('button', { name: 'Other journeys', exact: true })).toBeFocused();

      await page.keyboard.press('Enter');
      await journeysMenu(page).getByRole('button', { name: OTHER_ROUTE, exact: true }).click();
      await expect(page.locator('.start-screen')).toContainText(`on the ${OTHER_ROUTE.toLowerCase()}`);
      await expect(menu(page).getByRole('button', { name: 'Other journeys', exact: true })).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(journeysMenu(page).locator('[data-item]')).toHaveText(['Back', JOURNEY_NAMES.code]);
    });

    test('pauses a level on Esc or Menu, Continue playing on where it was and Restart going back to Boot', async ({
      page,
    }) => {
      await started(page);
      const level = page.locator('.caption .eyebrow i');
      await page.getByRole('button', { name: 'Skip level', exact: true }).click();
      await expect(level).toHaveText('02');

      await expect(async () => {
        await page.keyboard.press('Escape');
        await expect(page.getByRole('button', { name: 'Continue' })).toBeFocused({ timeout: 1_000 });
      }).toPass();
      await expect(menu(page).locator('[data-item]')).toHaveText(['Continue', 'Restart', 'Dashboard']);
      const { violations } = await new AxeBuilder({ page }).include('.start-screen').analyze();
      expect(violations.flatMap(({ id, nodes }) => nodes.map(({ html }) => `${id}: ${html}`))).toEqual([]);
      await page.keyboard.press('Enter');
      await expect(level).toHaveText('02');
      await expect(menu(page)).toHaveCount(0);

      await page.getByRole('button', { name: /^Menu/ }).click();
      await expect(page.getByRole('button', { name: 'Continue' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(menu(page)).toHaveCount(0);
      await expect(level).toHaveText('02');

      await page.getByRole('button', { name: /^Menu/ }).click();
      await menu(page).getByRole('button', { name: 'Restart' }).click();
      await expect(level).toHaveText('01');
      await expect(page.locator('.caption .eyebrow')).toContainText('Boot');
    });

    const listening = async (page: Page) => {
      await page.addInitScript((event) => {
        const heard: string[] = [];
        Object.assign(window, { heard });
        document.addEventListener(event, (each) => heard.push((each as CustomEvent<Measured>).detail.name));
      }, MEASURED);
      return () =>
        page.evaluate(() =>
          (window as unknown as { heard: string[] }).heard.filter((name) => name === 'story_complete'),
        );
    };

    test('measures a run played to the card as finished, and the card shown from the menu as not', async ({ page }) => {
      const finished = await listening(page);

      await playedToTheCard(page);
      await expect.poll(finished).toEqual(['story_complete']);

      await page.getByRole('button', { name: 'Main menu' }).click();
      await menu(page).getByRole('button', { name: 'Show your card' }).click();
      await expect(page.getByRole('button', { name: 'Main menu' })).toBeVisible();
      expect(await finished()).toEqual(['story_complete']);
    });

    test('plays a round of Bug run to its end with no board to send it to, and names none', async ({ page }) => {
      const toABoard: string[] = [];

      page.on('request', (request) => {
        if (request.url().includes('bug-run')) toABoard.push(request.url());
      });
      await page.goto('/index.html#card', { waitUntil: 'load' });
      await page.getByRole('button', { name: 'Main menu' }).click({ timeout: 10_000 });
      await menu(page).getByRole('button', { name: 'Bug run' }).click();
      await page.getByRole('button', { name: 'Play', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Round over' })).toBeVisible({ timeout: 30_000 });

      expect(toABoard).toEqual([]);
      await expect(page.getByText(/board/i)).toHaveCount(0);
    });

    test('publishes neither Bug run page, which only the service serves', () => {
      expect(publishedPages.filter((published) => published.startsWith('bug-run'))).toEqual([]);
    });

    test('counts a link straight to the card as reaching it, and offers every option after', async ({ page }) => {
      const finished = await listening(page);
      await page.goto('/index.html#card', { waitUntil: 'load' });
      await page.getByRole('button', { name: 'Main menu' }).click();

      await expect(menu(page).locator('[data-item]')).toHaveText([
        'Start',
        'Other journeys',
        'Level select',
        'Show your card',
        'Bug run',
        'Dashboard',
      ]);
      expect(await finished(), 'a link to the card plays nothing to finish').toEqual([]);
    });

    test('names what a level is about in its row in level select, the line under the selected row', async ({
      page,
    }) => {
      await page.goto('/index.html#card', { waitUntil: 'load' });
      await page.getByRole('button', { name: 'Main menu' }).click();
      await menu(page).getByRole('button', { name: 'Level select' }).click();
      const levelSelect = page.getByRole('navigation', { name: 'Level select' });

      const row = (number: string) => levelSelect.getByRole('button', { name: new RegExp(`^${number}`) });
      const lineHeight = async (number: string) => (await row(number).locator('.about').boundingBox())?.height ?? 0;

      for (const number of ['01', '02']) {
        await expect(row(number)).toBeFocused();
        const about = (await row(number).locator('.about').textContent()) ?? '';
        expect(about).not.toBe('');
        await expect(row(number)).toHaveAccessibleName(new RegExp(`${about.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
        expect(await lineHeight(number), 'the selected row shows its line').toBeGreaterThan(1);
        await page.keyboard.press('ArrowDown');
      }
      expect(await lineHeight('01'), 'a row no longer selected hides its line').toBeLessThanOrEqual(1);
    });

    test('plays on into Boot, announced, with no loader', async ({ page }) => {
      await started(page);

      await expect(page.getByRole('main')).toBeAttached();
      await expect(page.locator('.caption h2')).toBeVisible();
      await expect(page.locator('.caption .eyebrow')).toContainText('Boot');
      await expect(page.locator('.story-game p[aria-live]')).toHaveText(/^Level 1, Boot\. /);
      const { violations } = await new AxeBuilder({ page }).include('.caption').include('.hud').analyze();
      expect(violations.flatMap(({ id, nodes }) => nodes.map(({ html }) => `${id}: ${html}`))).toEqual([]);
    });

    test('says what the next level is about on its card, then beside its name, but on a phone only its name', async ({
      page,
    }) => {
      await started(page);
      await page.getByRole('button', { name: 'Skip level', exact: true }).click();
      const onTheCard = page.locator('.card.on small');
      await expect(onTheCard).not.toBeEmpty();
      const about = (await onTheCard.textContent()) ?? '';

      await expect(page.locator('.caption .eyebrow i')).toHaveText('02');
      const besideTheName = page.locator('.caption .eyebrow small');
      await expect(besideTheName).toHaveText(about);
      await expect(besideTheName).toBeVisible();

      await page.setViewportSize({ width: 375, height: 812 });
      await expect(besideTheName).toBeHidden();
      await expect(page.locator('.caption .eyebrow span')).toBeVisible();
    });

    test('opens the reader’s profile from Boot’s caption in a new tab, then hands Space back to the runner', async ({
      page,
      context,
    }) => {
      await started(page);
      const profile = page.locator('.caption .body').getByRole('link', { name: /^@\S+ \(opens in a new tab\)$/ });
      const href = await profile.getAttribute('href');
      expect(href, 'Boot links the reader’s handle').toMatch(/^https?:\/\/.+\/[^/]+$/);
      await expect(profile).toHaveAttribute('target', '_blank');
      await expect(profile).toHaveAttribute('rel', 'noopener noreferrer');
      await context.route(href ?? '', (route) => route.fulfill({ body: '' }));

      const [tab] = await Promise.all([context.waitForEvent('page'), profile.click()]);
      await tab.close();

      expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BODY');
    });

    test('skips through every level to the card, after which R and Main menu go back to the whole menu', async ({
      page,
    }) => {
      await playedToTheCard(page);
      await expect(page.getByText('run complete').first()).toBeVisible();

      await page.keyboard.press('r');
      await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeFocused();
      await expect(menu(page).locator('[data-item]')).toHaveText([
        'Start',
        'Other journeys',
        'Level select',
        'Show your card',
        'Bug run',
        'Dashboard',
      ]);
      const { violations } = await new AxeBuilder({ page }).include('.start-screen').analyze();
      expect(violations.flatMap(({ id, nodes }) => nodes.map(({ html }) => `${id}: ${html}`))).toEqual([]);

      await menu(page).getByRole('button', { name: 'Bug run' }).click();
      await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(menu(page).getByRole('button', { name: 'Bug run' })).toBeFocused();

      await menu(page).getByRole('button', { name: 'Show your card' }).click();
      await expect(page.getByRole('button', { name: 'Main menu' })).toBeVisible();
      await expect(page.getByText('run complete')).toHaveCount(0);
      await page.getByRole('button', { name: 'Main menu' }).click();

      await menu(page).getByRole('button', { name: 'Level select' }).click();
      await expect(
        page.getByRole('navigation', { name: 'Level select' }).getByRole('button', { name: /^01/ }),
      ).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await expect(page.locator('.caption .eyebrow i')).toHaveText('02');
    });

    test('leaves for the dashboard from the card, and the story’s edge-to-edge viewport with it', async ({ page }) => {
      await playedToTheCard(page);
      const viewport = page.locator('meta[name="viewport"]');
      await expect(viewport).toHaveAttribute('content', /viewport-fit=cover/);

      await page.getByRole('link', { name: 'Dashboard' }).click();

      await expect(page).toHaveURL(/dashboard/);
      await expect(viewport).not.toHaveAttribute('content', /viewport-fit=cover/);
      await expect(filterButtons(page)).toHaveCount(6);
      await page.mouse.move(640, 400);
      await page.mouse.wheel(0, 600);
      await expect.poll(() => page.evaluate(() => document.body.scrollTop), 'the dashboard scrolls').toBeGreaterThan(0);
    });
  });

  test.describe('the run in motion', () => {
    test.use({ reducedMotion: 'no-preference' });

    test('keeps a card shown from the menu unplayed while it collapses back to the menu', async ({ page }) => {
      await page.goto('/index.html#card', { waitUntil: 'load' });
      const back = page.getByRole('button', { name: 'Main menu' });
      await expect(back).toBeVisible({ timeout: 10_000 });

      await back.click();

      await expect(page.locator('.end.leaving')).toBeAttached();
      expect(await page.locator('.end.leaving .fol').count(), 'the end screen claims a run complete').toBe(0);
      await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeFocused();
    });

    test('holds the level to the top of the screen through a wipe, and the page still', async ({ page }) => {
      await page.goto('/index.html', { waitUntil: 'load' });
      await page.getByRole('button', { name: 'Start', exact: true }).press('Enter');
      const skip = page.getByRole('button', { name: 'Skip level', exact: true });
      await expect(skip).toBeVisible();
      await page.evaluate(() => {
        const worst = { scrolled: 0, top: 0, below: 0, wiped: false };
        Reflect.set(window, 'worst', worst);
        const watch = () => {
          const run = document.querySelector('.story-run');
          worst.wiped ||= run?.classList.contains('wiping') ?? false;
          worst.scrolled = Math.max(worst.scrolled, document.scrollingElement?.scrollTop ?? 0, document.body.scrollTop);
          worst.top = Math.max(worst.top, Math.abs(run?.getBoundingClientRect().top ?? 0));
          worst.below = Math.max(worst.below, document.body.scrollHeight - innerHeight);
          requestAnimationFrame(watch);
        };
        watch();
      });

      const level = page.locator('.caption .eyebrow i');
      await expect(async () => {
        if ((await level.textContent()) !== '02') await skip.click({ timeout: 1_000 });
        await expect(level).toHaveText('02', { timeout: 1_000 });
      }).toPass({ timeout: 20_000 });
      await expect(page.locator('.story-run')).not.toContainClass('wiping');

      expect(await page.evaluate(() => Reflect.get(window, 'worst'))).toEqual({
        scrolled: 0,
        top: 0,
        below: 0,
        wiped: true,
      });
    });
  });

  test.describe('the hop between the run and the dashboard', () => {
    test.use({ reducedMotion: 'no-preference' });

    const startScreen = async (page: Page) => {
      await page.goto('/index.html', { waitUntil: 'load' });
      await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
      await markLoaded(page);
    };

    const toTheDashboard = (page: Page) =>
      page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Dashboard' }).click();

    test('keeps the gate field in place from the start screen to the dashboard’s backdrop, and back', async ({
      page,
    }) => {
      await startScreen(page);

      const there = nextHop(page);
      await toTheDashboard(page);
      expect(await there).toMatchObject({
        left: expect.arrayContaining([GATE_FIELD]),
        arrived: expect.arrayContaining([GATE_FIELD]),
        animated: expect.arrayContaining([`::view-transition-group(${GATE_FIELD})`]),
      });
      await expect(backdrop(page)).toBeVisible();

      const back = nextHop(page);
      await page.goBack();
      expect(await back).toMatchObject({
        left: expect.arrayContaining([GATE_FIELD]),
        arrived: expect.arrayContaining([GATE_FIELD]),
        animated: expect.arrayContaining([`::view-transition-group(${GATE_FIELD})`]),
      });
      expect(await notReloaded(page)).toBe(true);
    });

    test('morphs the card’s emblem into the dashboard hero’s, and back', async ({ page }) => {
      await page.goto('/index.html#card', { waitUntil: 'load' });
      await expect(page.locator('.tilt canvas.live')).toBeVisible({ timeout: 10_000 });
      await markLoaded(page);

      const there = nextHop(page);
      await page.getByRole('link', { name: 'Dashboard' }).click();

      expect(await there).toMatchObject({
        left: expect.arrayContaining([ARCHETYPE_EMBLEM]),
        arrived: expect.arrayContaining([ARCHETYPE_EMBLEM]),
        animated: expect.arrayContaining([`::view-transition-group(${ARCHETYPE_EMBLEM})`]),
      });

      const back = nextHop(page);
      await page.goBack();

      expect(await back).toMatchObject({
        left: expect.arrayContaining([ARCHETYPE_EMBLEM]),
        arrived: expect.arrayContaining([ARCHETYPE_EMBLEM]),
        animated: expect.arrayContaining([`::view-transition-group(${ARCHETYPE_EMBLEM})`]),
      });
      await expect(page.locator('.tilt canvas.live')).toBeVisible({ timeout: 10_000 });
      await expect(page.locator('[data-card-landing]')).toHaveCount(0);
      expect(await notReloaded(page)).toBe(true);
    });

    test('carries no emblem back to the start screen', async ({ page }) => {
      await page.goto('/index.html', { waitUntil: 'load' });
      await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
      await page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Dashboard' }).click();
      await expect(backdrop(page)).toBeVisible();

      const back = nextHop(page);
      await page.goBack();

      expect((await back).arrived).not.toContain(ARCHETYPE_EMBLEM);
    });

    test.describe('for a reader who asks for reduced motion', () => {
      test.use({ reducedMotion: 'reduce' });

      test('moves nothing, the named elements included', async ({ page }) => {
        await startScreen(page);

        const there = nextHop(page);
        await toTheDashboard(page);

        expect(await there).toMatchObject({ arrived: expect.arrayContaining([GATE_FIELD]), animated: [] });
      });
    });

    test.describe('on a browser without view transitions', () => {
      test.beforeEach(({ page }) =>
        page.addInitScript(() => Reflect.deleteProperty(Document.prototype, 'startViewTransition')),
      );

      const fadesSeen = () => {
        const seen = new Set<string>();
        Reflect.set(window, 'fadesSeen', seen);
        new MutationObserver(() => {
          const phase = document.documentElement.getAttribute('data-astro-transition-fallback');
          if (phase) seen.add(`${phase}: ${getComputedStyle(document.body).animationName}`);
        }).observe(document.documentElement, { attributeFilter: ['data-astro-transition-fallback'] });
      };

      test('fades the start screen out and the dashboard in', async ({ page }) => {
        await startScreen(page);
        await page.evaluate(fadesSeen);

        await toTheDashboard(page);
        await expect(backdrop(page)).toBeVisible();

        expect(await page.evaluate(() => [...(Reflect.get(window, 'fadesSeen') as Set<string>)])).toEqual(
          expect.arrayContaining(['old: fade-out', 'new: fade-in']),
        );
        expect(await notReloaded(page)).toBe(true);
      });
    });
  });

  test.describe('the run on a phone held upright', () => {
    test.use({ reducedMotion: 'reduce', viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });

    test('asks for the phone to be turned sideways once a level starts, not on the start screen', async ({ page }) => {
      await page.goto('/index.html', { waitUntil: 'load' });
      const rotate = page.getByRole('status').filter({ hasText: 'Turn your phone sideways' });
      await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
      await expect(rotate).toBeHidden();

      await page.getByRole('button', { name: 'Start', exact: true }).tap();

      await expect(rotate).toBeVisible();
    });
  });

  test('keeps each card’s filters behind a Filter button that says whether they are shown', async ({ page }) => {
    await page.goto('/dashboard.html', { waitUntil: 'load' });
    await expect(filterButtons(page)).toHaveCount(6);

    const controls = await filterButtons(page).first().getAttribute('aria-controls');
    const filter = page.locator(`[aria-controls="${controls}"]`);
    const filters = page.locator(`#${controls}`);
    await expect(filter).toHaveAttribute('aria-expanded', 'false');
    await expect(filters).toBeHidden();

    await filter.click();

    await expect(filter).toHaveAttribute('aria-expanded', 'true');
    await expect(filters).toBeVisible();
  });

  test('labels every toggle a switch that says whether it is on, and flips when pressed', async ({ page }) => {
    await page.goto('/dashboard.html', { waitUntil: 'load' });
    await expect(filterButtons(page)).toHaveCount(6);
    for (const filter of await filterButtons(page).all()) await filter.click();

    const switches = page.getByRole('switch');
    await expect(
      switches.first(),
      'no Include private switch: build from data with private work, `pnpm fixtures:generate --includePrivate -y 2026`',
    ).toBeVisible();
    for (const toggle of await switches.all()) {
      await expect(toggle).toHaveAccessibleName(/\S/);
      await expect(toggle).toHaveAttribute('aria-checked', /^(true|false)$/);
    }

    const first = switches.first();
    const before = await first.getAttribute('aria-checked');
    await first.click();
    await expect(first).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true');
  });

  test('opens the work behind a person in Top interactions on a press, and closes it on the next', async ({ page }) => {
    await page.goto('/dashboard.html', { waitUntil: 'load' });
    const card = page
      .getByRole('heading', { name: 'Top interactions' })
      .locator('xpath=ancestor::div[.//li/button[@aria-pressed]][1]');
    const person = card.locator('li > button[aria-pressed]').first();
    const work = card.getByRole('region', { name: /^Work with @/ });

    await person.click();

    await expect(person).toHaveAttribute('aria-pressed', 'true');
    await expect(work).toBeFocused();
    await expect(work.getByRole('link').first()).toHaveAttribute('href', /^https?:\/\//);

    await person.click();

    await expect(work).toBeHidden();
  });

  test('draws every icon from the sprite it publishes, asking no other host for one', async ({ page, baseURL }) => {
    if (baseURL === undefined) throw new Error('playwright.config.ts must set use.baseURL');
    for (const file of publishedPages) {
      await page.goto(`/${file}`, { waitUntil: 'load' });
      const sprites = await page
        .locator('svg use')
        .evaluateAll((uses) => uses.map((use) => new URL(use.getAttribute('href') ?? '', document.baseURI).href));
      expect(
        sprites.filter((href) => !href.startsWith(baseURL)),
        `${file} reaches another host for an icon`,
      ).toEqual([]);
    }
  });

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

    await page.goto('/dashboard.html', { waitUntil: 'load' });
    await settle();
    const dashboardThenStory = [...(await page.evaluate(navLinks))].reverse();
    const followed: string[] = [];
    for (const href of dashboardThenStory) {
      if (!(await page.evaluate(followNavLink, href))) break;
      await settle();
      followed.push(href);
      counted.push({ at: `→ ${href}`, ...(await page.evaluate(readWatchers)) });
    }

    expect.soft(counted.filter(({ documentElement }) => documentElement > 1)).toEqual([]);
    expect.soft(counted.filter(({ resize }) => resize > 1)).toEqual([]);
    expect.soft(followed, 'nav links followed').toEqual(dashboardThenStory);
    expect.soft(dashboardThenStory.length).toBeGreaterThan(1);
    expect(counted.some(({ documentElement, resize }) => documentElement === 1 && resize === 1)).toBe(true);
  });
});
