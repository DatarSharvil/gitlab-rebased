import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { StorybookIndex } from '~/web/testing/visualShots';
import { builtFor } from './visual';

const LAPTOPS = [
  { width: 1512, height: 860 },
  { width: 1440, height: 800 },
  { width: 1366, height: 768 },
  { width: 1024, height: 768 },
  { width: 1280, height: 720 },
];

const index: StorybookIndex = JSON.parse(readFileSync(`${builtFor('after', 'storybook')}/index.json`, 'utf8'));
const stories = Object.values(index.entries)
  .filter(({ type, title }) => type === 'story' && title === 'Levels/End screen')
  .map(({ id }) => id);
if (stories.length === 0) throw new Error('The Storybook index has no Levels/End screen story, so nothing is checked');

for (const viewport of LAPTOPS) {
  test.describe(`${viewport.width} by ${viewport.height}`, () => {
    test.use({ viewport });

    for (const id of stories) {
      test(`${id} shows its action bar whole and clear of the card`, async ({ page }) => {
        await page.goto(`/after/storybook/iframe.html?id=${id}&viewMode=story`);
        await page.locator('.actbar').waitFor();
        // The page's fonts swap in, and the fallback face wraps the copy differently.
        const { bar, card } = await page.evaluate(async () => {
          await Promise.all([...document.fonts].map((face) => face.load()));
          const box = (selector: string) => {
            const rect = document.querySelector(selector)?.getBoundingClientRect();
            return rect && { top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left };
          };
          return { bar: box('.actbar'), card: box('.cardwrap') };
        });
        if (!bar || !card) throw new Error(`${id} draws no action bar or no card`);

        expect(bar.bottom, 'the action bar runs past the bottom of the screen').toBeLessThanOrEqual(viewport.height);
        const apart =
          bar.top >= card.bottom || card.top >= bar.bottom || bar.left >= card.right || card.left >= bar.right;
        expect(apart, 'the action bar overlaps the card').toBe(true);
      });
    }
  });
}
