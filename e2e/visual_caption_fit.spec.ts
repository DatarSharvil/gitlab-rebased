import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { KEPT_CLEAR, LIVE, type StorybookIndex } from '~/web/testing/visualShots';
import { builtFor } from './visual';

const VIEWPORTS = [
  { name: 'desktop', use: { viewport: { width: 1280, height: 720 } } },
  { name: 'laptop', use: { viewport: { width: 1024, height: 768 } } },
  {
    name: 'phone',
    use: { viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  },
];

const index: StorybookIndex = JSON.parse(readFileSync(`${builtFor('after', 'storybook')}/index.json`, 'utf8'));
const stories = Object.values(index.entries)
  .filter(({ type, title, tags = [] }) => type === 'story' && title.startsWith('Levels/') && !tags.includes(LIVE))
  .filter(
    ({ title, id }) =>
      !['Levels/End screen', 'Levels/Start screen', 'Levels/Run'].includes(title) && !id.endsWith('--rotate-prompt'),
  )
  .map(({ id }) => id);
if (stories.length === 0) throw new Error('The Storybook index has no level story, so nothing is checked');

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const meets = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

for (const { name, use } of VIEWPORTS) {
  test.describe(name, () => {
    test.use({ ...use, reducedMotion: 'reduce' });

    for (const id of stories) {
      test(`${id} keeps the caption's band and list off the runner, collectible, toast, tips and labels`, async ({
        page,
      }) => {
        await page.goto(`/after/storybook/iframe.html?id=${id}&viewMode=story`);
        await page.locator('.caption').waitFor({ state: 'attached' });
        const { plates, clear, labels } = await page.evaluate(async (key) => {
          await Promise.all([...document.fonts].map((face) => face.load()));
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          const frame = document.querySelector('.story-game')?.getBoundingClientRect();
          if (!frame) throw new Error('no game on the page');
          const boxes = (selector: string) =>
            [...document.querySelectorAll(selector)]
              .map((each) => each.getBoundingClientRect())
              .filter(({ width, height }) => width > 0 && height > 0)
              .map(({ left, right, top, bottom }) => ({
                left: left - frame.left,
                right: right - frame.left,
                top: top - frame.top,
                bottom: bottom - frame.top,
              }));
          const kept: () => Box[] = Reflect.get(window, key);
          return {
            plates: boxes('.caption:not(.dim) .band, .caption:not(.dim) .read li:not(.cut)'),
            clear: [...kept(), ...boxes('.hud .toast, .tips .tip')],
            labels: boxes('.labels .label.shown'),
          };
        }, KEPT_CLEAR);

        const under = (boxes: Box[]) =>
          plates.flatMap((plate) => boxes.filter((box) => meets(plate, box)).map((box) => ({ plate, box })));
        expect(
          under(clear),
          'the band or a list line sits over the runner, its collectible, the toast or a tip',
        ).toEqual([]);
        expect(under(labels), 'a label shows under the band or a list line instead of moving or hiding').toEqual([]);
      });
    }
  });
}
