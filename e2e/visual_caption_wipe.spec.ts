import { expect, type Page, test } from '@playwright/test';
import { GAME_PROBE } from '~/web/testing/visualShots';

interface Seen {
  wiping: boolean;
  band: boolean;
  caption: boolean;
}

test.use({ viewport: { width: 1280, height: 720 }, reducedMotion: 'no-preference' });

const RUN = '/after/storybook/iframe.html?id=levels-run--run&viewMode=story';

const started = async (page: Page) => {
  await page.goto(RUN);
  await page.locator('.story-run').waitFor();
  await page.keyboard.press('Enter');
  await expect(page.locator('.story-run.in-level .caption:not(.dim) h2')).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => bandDrawn(page)).toBe(true);
};

const bandDrawn = (page: Page) => page.evaluate((key) => Reflect.get(window, key).band() !== null, GAME_PROBE);

const watching = (page: Page) =>
  page.evaluate((key) => {
    const seen: Seen[] = [];
    const shows = (element: Element | null) => {
      if (!element || getComputedStyle(element).visibility !== 'visible') return false;
      let opacity = 1;
      for (let at: Element | null = element; at; at = at.parentElement) opacity *= Number(getComputedStyle(at).opacity);
      return opacity > 0;
    };
    const sample = () => {
      seen.push({
        wiping: !!document.querySelector('.story-run')?.classList.contains('wiping'),
        band: Reflect.get(window, key).band() !== null,
        caption: shows(document.querySelector('.caption')),
      });
      if (!Reflect.get(window, '__stopWatching')) afterPaint();
    };
    const afterPaint = () => requestAnimationFrame(() => setTimeout(sample));
    Reflect.set(window, '__seen', seen);
    Reflect.set(window, '__stopWatching', false);
    afterPaint();
  }, GAME_PROBE);

const watched = (page: Page): Promise<Seen[]> =>
  page.evaluate(() => {
    Reflect.set(window, '__stopWatching', true);
    return Reflect.get(window, '__seen');
  });

const skipped = async (page: Page) => {
  await page.keyboard.press('n');
  await expect(page.locator('.story-run.wiping')).toHaveCount(1, { timeout: 10_000 });
  await expect(page.locator('.story-run.wiping')).toHaveCount(0, { timeout: 15_000 });
};

const uncovered = (seen: Seen[]) => seen.filter(({ caption, band }) => band && !caption).length;

test('the caption band leaves with the caption when the run wipes to the next level, and comes back with it', async ({
  page,
}) => {
  await started(page);
  const before = await page.locator('.caption h2').textContent();
  await watching(page);
  await skipped(page);
  await expect(page.locator('.caption h2')).not.toHaveText(before ?? '');
  await expect.poll(() => bandDrawn(page)).toBe(true);

  const seen = await watched(page);
  expect(
    seen.some(({ wiping }) => wiping),
    'no frame was drawn during the wipe',
  ).toBe(true);
  expect(
    seen.filter(({ wiping, band }) => wiping && band).length,
    'the band showed while the run wiped between levels',
  ).toBe(0);
  expect(uncovered(seen), 'the band showed with no caption in front of it').toBe(0);
});

test('the caption band leaves while the menu is open over a level, and comes back on Continue', async ({ page }) => {
  await started(page);
  await watching(page);
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Continue' })).toBeFocused({ timeout: 1_000 });
  }).toPass();
  await page.waitForTimeout(1_200);
  await page.keyboard.press('Enter');
  await expect(page.locator('.story-run.in-level .caption:not(.dim) h2')).toBeVisible({ timeout: 10_000 });
  await expect.poll(() => bandDrawn(page)).toBe(true);

  const seen = await watched(page);
  expect(
    seen.some(({ caption }) => !caption),
    'the menu never hid the caption',
  ).toBe(true);
  expect(uncovered(seen), 'the band showed with no caption in front of it').toBe(0);
});

test('the last level hands the finale a frame without the caption band', async ({ page }) => {
  test.setTimeout(180_000);
  await started(page);
  const total = Number((await page.locator('.hud .top-right i').textContent())?.replace(/\D/g, ''));
  const number = () => page.locator('.caption .eyebrow i').textContent().then(Number);
  while ((await number()) < total) await skipped(page);
  await expect.poll(() => bandDrawn(page)).toBe(true);

  await page.evaluate((key) => {
    const world = document.querySelector<HTMLCanvasElement>('.story-game canvas.world');
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    const game: { redrawn: (drawn: { band?: boolean }) => void } = Reflect.get(window, key);
    CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
      if (world && args[0] === world && this.canvas !== world && !Reflect.has(window, '__handed')) {
        const context = world.getContext('2d');
        const handed = context?.getImageData(0, 0, world.width, world.height);
        game.redrawn({ band: false });
        const bare = context?.getImageData(0, 0, world.width, world.height);
        if (handed && context) context.putImageData(handed, 0, 0);
        Reflect.set(window, '__handed', !!handed && !!bare && handed.data.every((value, i) => value === bare.data[i]));
      }
      return Reflect.apply(drawImage, this, args);
    } as typeof drawImage;
  }, GAME_PROBE);
  await watching(page);
  await page.keyboard.press('n');
  await expect.poll(() => page.evaluate(() => Reflect.get(window, '__handed')), { timeout: 15_000 }).toBeDefined();
  await page.waitForTimeout(1_000);

  const seen = await watched(page);
  expect(
    await page.evaluate(() => Reflect.get(window, '__handed')),
    'the frame the finale starts from has the band in it',
  ).toBe(true);
  expect(uncovered(seen), 'the band showed with no caption in front of it').toBe(0);
});
