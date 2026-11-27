import { expect, type Page, test } from '@playwright/test';
import { GAME_PROBE } from '~/web/testing/visualShots';

const VIEWPORTS = [
  { name: 'desktop', viewport: { width: 1280, height: 720 } },
  { name: 'laptop', viewport: { width: 1024, height: 768 } },
];

const STORIES = [
  'levels-camp--guardian',
  'levels-the-canal--guardian',
  'levels-first-commit--guardian',
  'levels-the-big-climb--guardian',
];

interface Frame {
  band: string;
  caption: string;
  runner: string;
}

const watching = (page: Page) =>
  page.evaluate((key) => {
    const frames: Frame[] = [];
    const game: { band: () => unknown; runner: () => unknown } = Reflect.get(window, key);
    const sample = () => {
      const caption = document.querySelector<HTMLElement>('.caption');
      frames.push({
        band: JSON.stringify(game.band()),
        caption: caption
          ? [caption.offsetLeft, caption.offsetTop, caption.offsetWidth, caption.offsetHeight].join()
          : '',
        runner: JSON.stringify(game.runner()),
      });
      if (!Reflect.get(window, '__stopWatching')) afterPaint();
    };
    const afterPaint = () => requestAnimationFrame(() => setTimeout(sample));
    Reflect.set(window, '__frames', frames);
    afterPaint();
  }, GAME_PROBE);

const hop = async (page: Page, toward: 'ArrowLeft' | 'ArrowRight') => {
  await page.keyboard.down(toward);
  for (let jump = 0; jump < 3; jump++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(420);
    await page.keyboard.press('Space');
    await page.waitForTimeout(700);
  }
  await page.keyboard.up(toward);
};

for (const { name, viewport } of VIEWPORTS) {
  test.describe(name, () => {
    test.use({ viewport, reducedMotion: 'reduce' });

    for (const id of STORIES) {
      test(`${id} holds its band still while the runner runs and jumps under it, changing only with the caption`, async ({
        page,
      }) => {
        await page.goto(`/after/storybook/iframe.html?id=${id}&viewMode=story`);
        await page.locator('.caption').waitFor({ state: 'attached' });
        await page.evaluate(async () => {
          await Promise.all([...document.fonts].map((face) => face.load()));
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        });
        await watching(page);
        await hop(page, 'ArrowLeft');
        await hop(page, 'ArrowRight');
        const frames: Frame[] = await page.evaluate(() => {
          Reflect.set(window, '__stopWatching', true);
          return Reflect.get(window, '__frames');
        });

        expect(new Set(frames.map(({ runner }) => runner)).size, 'the runner never moved').toBeGreaterThan(30);
        expect(frames[0]?.band, 'the caption shows no band').not.toBe('null');
        const bandsPerCaption = new Map<string, Set<string>>();
        for (const { caption, band } of frames)
          bandsPerCaption.set(caption, (bandsPerCaption.get(caption) ?? new Set()).add(band));
        const moved = [...bandsPerCaption].filter(([, bands]) => bands.size > 1);
        expect(moved, 'the band moved with the runner while the caption stood still').toEqual([]);
      });
    }
  });
}
