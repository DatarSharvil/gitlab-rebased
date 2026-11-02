import { readdirSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { BACKDROP_INKS, DARKEST_INKS } from '../src/web/index/backdrop';
import { BG } from '../src/web/index/palette';
import { luminance, screened } from '../src/web/testing/contrast';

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

const LAND_UNDER_COPY = (() => {
  const grounds = [...DARKEST_INKS].map((ink) =>
    screened(BG, BACKDROP_INKS[ink] ?? [255, 255, 255]).map((value) => Math.ceil(value)),
  );
  const [r, g, b] = grounds.reduce((brightest, each) => (luminance(each) > luminance(brightest) ? each : brightest));
  return `rgb(${r},${g},${b})`;
})();

const actionBar = (page: Page) => page.locator('#action-bar');

// The dashboard cards are client:only islands, which mount after load.
const filterButtons = (page: Page) => page.getByRole('button', { name: 'Filter', exact: true });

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
  const lightToken = defaultBackground();
  document.documentElement.classList.add('gl-dark');
  const darkToken = defaultBackground();
  document.documentElement.classList.remove('gl-dark');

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
      const light = await defaultBackground(page);

      await toggle(page).click();
      expect(await glDark(page), 'gl-dark once toggled').toBe(true);
      expect(await defaultBackground(page), '--gl-background-color-default once toggled').not.toBe(light);

      await page.reload({ waitUntil: 'load' });
      expect(await glDark(page), 'gl-dark after a reload').toBe(true);

      await toggle(page).click();
      expect(await glDark(page), 'gl-dark once toggled back').toBe(false);
      expect(await defaultBackground(page), '--gl-background-color-default once toggled back').toBe(light);

      await page.reload({ waitUntil: 'load' });
      expect(await glDark(page), 'gl-dark after the second reload').toBe(false);
    });

    for (const colorScheme of ['light', 'dark'] as const) {
      test.describe(`on a machine that asks for ${colorScheme}`, () => {
        test.use({ colorScheme });

        test('follows the system setting, no choice being stored', async ({ page }) => {
          await page.goto('/dashboard.html', { waitUntil: 'load' });

          expect(await glDark(page), `gl-dark on a machine asking for ${colorScheme}`).toBe(colorScheme === 'dark');
        });

        test('paints no canvas behind the title, only the charts’ own', async ({ page }) => {
          await page.goto('/dashboard.html', { waitUntil: 'load' });
          await expect
            .poll(async () => unsettled(await page.evaluate(surveyIslands)).length, { timeout: 20_000 })
            .toBe(0);

          expect(await page.locator('canvas:not([_echarts_instance_] canvas)').count()).toBe(0);
        });
      });
    }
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

  for (const [file, current] of [
    ['index.html', 'Rebased story'],
    ['dashboard.html', 'Dashboard'],
  ] as const) {
    test(`marks ${current} as the page being read in the action bar on ${file}`, async ({ page }) => {
      await page.goto(`/${file}`, { waitUntil: 'load' });

      await expect(actionBar(page).locator('[aria-current="page"]')).toHaveCount(1);
      await expect(actionBar(page).getByRole('link', { name: current })).toHaveAttribute('aria-current', 'page');
    });
  }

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

  test.describe('stepping the story with the keyboard', () => {
    test.use({ reducedMotion: 'reduce' });

    test('begins on Enter, steps each part with the arrows and j/k, and says where it landed', async ({ page }) => {
      await page.goto('/index.html', { waitUntil: 'load' });
      const ticks = page.getByRole('toolbar', { name: 'Parts' }).getByRole('button');
      await expect(ticks.first()).toHaveAttribute('aria-current', 'step');
      const count = await ticks.count();
      const heard = page.getByRole('status').filter({ hasText: /^Part / });

      await page.keyboard.press('Enter');
      await expect(heard).toHaveText(new RegExp(`^Part 2 of ${count}: `));
      await expect(ticks.nth(1)).toHaveAttribute('aria-current', 'step');

      for (let part = 3; part <= count; part += 1) {
        await page.keyboard.press(part % 2 ? 'ArrowRight' : 'j');
        await expect(heard).toHaveText(new RegExp(`^Part ${part} of ${count}: `));
        await expect(ticks.nth(part - 1)).toHaveAttribute('aria-current', 'step');
      }
      await expect(heard).toHaveText(`Part ${count} of ${count}: The main road. You kept the main road open.`);

      await page.keyboard.press('ArrowLeft');
      await expect(heard).toHaveText(new RegExp(`^Part ${count - 1} of ${count}: `));
      await page.keyboard.press('k');
      await expect(heard).toHaveText(new RegExp(`^Part ${count - 2} of ${count}: `));
      await expect(ticks.nth(count - 3)).toHaveAttribute('aria-current', 'step');
    });

    test('rings no heading it steps focus to, while a tick it moves to keeps its ring', async ({ page }) => {
      const ring = () =>
        page.evaluate(() => {
          const focused = document.activeElement as HTMLElement;
          const { outlineStyle, boxShadow } = getComputedStyle(focused);
          return { tag: focused.tagName, ringed: outlineStyle !== 'none' || boxShadow !== 'none' };
        });

      await page.goto('/index.html', { waitUntil: 'load' });
      const ticks = page.getByRole('toolbar', { name: 'Parts' }).getByRole('button');
      await expect(ticks.first()).toHaveAttribute('aria-current', 'step');

      await page.keyboard.press('Enter');
      await page.keyboard.press('ArrowRight');
      await expect(ticks.nth(2)).toHaveAttribute('aria-current', 'step');
      expect(await ring()).toEqual({ tag: 'H2', ringed: false });

      await ticks.nth(2).focus();
      await page.keyboard.press('ArrowRight');
      await expect(ticks.nth(3)).toBeFocused();
      expect(await ring()).toEqual({ tag: 'BUTTON', ringed: true });
    });

    test('moves along the tick bar with the arrows and End, and goes to a part on Enter', async ({ page }) => {
      await page.goto('/index.html', { waitUntil: 'load' });
      const ticks = page.getByRole('toolbar', { name: 'Parts' }).getByRole('button');
      await expect(ticks.first()).toHaveAttribute('aria-current', 'step');
      const count = await ticks.count();
      await ticks.first().focus();

      await page.keyboard.press('End');
      await expect(ticks.last()).toBeFocused();
      await page.keyboard.press('ArrowLeft');
      await expect(ticks.nth(count - 2)).toBeFocused();
      await page.keyboard.press('Enter');

      await expect(page.getByRole('status').filter({ hasText: /^Part / })).toHaveText(
        new RegExp(`^Part ${count - 1} of ${count}: `),
      );
      await expect(ticks.nth(count - 2)).toHaveAttribute('aria-current', 'step');
      await expect(ticks.nth(count - 2)).not.toBeFocused();
    });
  });

  test.describe('the story on a phone', () => {
    test.use({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });

    test('pins each part’s copy across the top, leaving the screen below it to the room', async ({ page }) => {
      await page.goto('/index.html', { waitUntil: 'load' });
      const ticks = page.getByRole('toolbar', { name: 'Parts' }).getByRole('button');
      await expect(ticks.first()).toHaveAttribute('aria-current', 'step');

      await page.keyboard.press('Enter');
      for (let part = 2; part <= 9; part += 1) {
        if (part > 2) await page.keyboard.press('ArrowRight');
        await expect(ticks.nth(part - 1)).toHaveAttribute('aria-current', 'step');
        const copy = await page.locator('h2:focus').evaluate((heading) => {
          const box = (heading.parentElement ?? heading).getBoundingClientRect();
          return { top: box.top, bottom: box.bottom, width: box.width };
        });
        expect(copy.top).toBeLessThan(844 * 0.15);
        expect(copy.bottom).toBeLessThan(844 * 0.5);
        expect(copy.width).toBeGreaterThan(390 - 2 * 32 - 1);
      }
    });
  });

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
  ]) {
    test.describe(`the story's parts at ${viewport.width}×${viewport.height}`, () => {
      test.use({ reducedMotion: 'reduce', viewport });

      test('start each part’s eyebrow and copy below the action bar', async ({ page }) => {
        await page.goto('/index.html', { waitUntil: 'load' });
        const ticks = page.getByRole('toolbar', { name: 'Parts' }).getByRole('button');
        await expect(ticks.first()).toHaveAttribute('aria-current', 'step');
        const bar = await actionBar(page).boundingBox();
        const count = await ticks.count();
        const found: string[] = [];

        await page.keyboard.press('Enter');
        for (let part = 2; part <= count; part += 1) {
          if (part > 2) await page.keyboard.press('ArrowRight');
          await expect(ticks.nth(part - 1)).toHaveAttribute('aria-current', 'step');
          const frame = page.locator('[data-frame]').nth(part - 1);
          const boxes = await frame.evaluate((element) =>
            [...element.querySelectorAll('[data-eyebrow], h2')].map((each) => {
              const { left, right, top, bottom } = each.getBoundingClientRect();
              return { what: each.textContent?.trim().slice(0, 24) ?? '', left, right, top, bottom };
            }),
          );
          expect(boxes.length, `part ${part} has an eyebrow and a headline`).toBe(2);
          for (const { what, left, right, top, bottom } of boxes) {
            const meets =
              bar && left < bar.x + bar.width && right > bar.x && top < bar.y + bar.height && bottom > bar.y;
            if (meets) found.push(`part ${part}: “${what}” under the action bar`);
          }
        }
        expect(found).toEqual([]);
      });
    });
  }

  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 390, height: 844 },
  ]) {
    test.describe(`the story at ${viewport.width}×${viewport.height}`, () => {
      test.use({ reducedMotion: 'reduce', viewport });

      test('sets every frame’s copy at WCAG AA contrast, over the brightest of the land’s darkest inks where it lies', async ({
        page,
      }) => {
        await page.goto('/index.html', { waitUntil: 'load' });
        await page.addStyleTag({
          content: `[data-checking] .scroll-story > div:has(canvas) { display: none !important; }
            [data-checking][data-on-land] [style*="--bg"] { --bg: ${LAND_UNDER_COPY} !important; }`,
        });
        const ticks = page.getByRole('toolbar', { name: 'Parts' }).getByRole('button');
        await expect(ticks.first()).toHaveAttribute('aria-current', 'step');
        const frames = page.locator('[data-frame]');
        const count = await frames.count();
        expect(count).toBe(await ticks.count());
        const html = page.locator('html');
        const onLand = () =>
          page.locator('canvas.forced-colors\\:gl-hidden').evaluate(async (ground: HTMLCanvasElement) => {
            await new Promise((settled) => requestAnimationFrame(() => requestAnimationFrame(settled)));
            const { data } = ground.getContext('2d')?.getImageData(0, 0, ground.width, ground.height) ?? { data: [] };
            return data.some((value, at) => at % 4 === 3 && value > 0);
          });
        const lands: number[] = [];

        for (let frame = 0; frame < count; frame += 1) {
          if (frame > 0) await page.keyboard.press(frame === 1 ? 'Enter' : 'ArrowRight');
          await expect(ticks.nth(frame)).toHaveAttribute('aria-current', 'step');
          const landed = await onLand();
          if (landed) lands.push(frame);
          await html.evaluate((root, on) => {
            root.setAttribute('data-checking', '');
            root.toggleAttribute('data-on-land', on);
          }, landed);
          await frames.nth(frame).evaluate((element) => element.setAttribute('data-frame-checked', ''));
          const { violations, passes } = await new AxeBuilder({ page })
            .include('[data-frame-checked]')
            .withRules(['color-contrast'])
            .analyze();
          await frames.nth(frame).evaluate((element) => element.removeAttribute('data-frame-checked'));
          await html.evaluate((root) => root.removeAttribute('data-checking'));
          expect(violations.flatMap(({ nodes }) => nodes.map(({ html }) => `frame ${frame}: ${html}`))).toEqual([]);
          expect(passes.flatMap(({ nodes }) => nodes).length, `frame ${frame} has copy to check`).toBeGreaterThan(0);
        }
        expect(lands.length, 'frames on the land').toBeGreaterThan(count / 2);
      });
    });
  }

  test.describe('the story in forced colors', () => {
    test.use({ forcedColors: 'active' });

    test('hides the backdrop, leaving the copy in system colors', async ({ page }) => {
      await page.goto('/index.html', { waitUntil: 'load' });
      const ground = page.locator('canvas.forced-colors\\:gl-hidden').first();
      await expect(ground).toBeAttached();
      expect(await ground.evaluate((element) => getComputedStyle(element).display)).toBe('none');
    });
  });

  test('leaves the story by the action bar', async ({ page }) => {
    await page.goto('/index.html', { waitUntil: 'load' });

    await actionBar(page).getByRole('link', { name: 'Dashboard' }).click();

    await expect(page).toHaveURL(/dashboard/);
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
    const person = page.getByRole('button', { name: /items? together/ }).first();
    const work = page.locator('section', { has: page.getByRole('heading', { name: /^Work with @/ }) });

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

    const links = await page.evaluate(navLinks);
    const followed: string[] = [];
    for (const href of links) {
      if (!(await page.evaluate(followNavLink, href))) break;
      await settle();
      followed.push(href);
      counted.push({ at: `→ ${href}`, ...(await page.evaluate(readWatchers)) });
    }

    expect.soft(counted.filter(({ documentElement }) => documentElement > 1)).toEqual([]);
    expect.soft(counted.filter(({ resize }) => resize > 1)).toEqual([]);
    expect.soft(followed, 'nav links followed').toEqual(links);
    expect.soft(links.length).toBeGreaterThan(1);
    expect(counted.some(({ documentElement, resize }) => documentElement === 1 && resize === 1)).toBe(true);
  });
});
