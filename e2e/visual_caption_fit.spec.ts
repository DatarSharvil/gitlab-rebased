import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { GAME_PROBE, LIVE, type StorybookIndex } from '~/web/testing/visualShots';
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

interface Measured {
  shown: boolean;
  band: Box | null;
  caption: Box;
  untouched: Record<string, number | null>;
  dimmed: number | null;
  stacked: string[];
}

const KEPT = 0.2;
const DIMMED = 0.95;

const measured = (page: Page) =>
  page.evaluate(async (key): Promise<Measured> => {
    await Promise.all([...document.fonts].map((face) => face.load()));
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    type Drawn = { band?: boolean; runner?: boolean; collectible?: boolean; objects?: boolean; bandAlpha?: number };
    type Probe = {
      band: () => { x: number; y: number; w: number; h: number } | null;
      runner: () => Box | null;
      collectible: () => Box | null;
      redrawn: (drawn: Drawn) => void;
    };
    const game: Probe = Reflect.get(window, key);
    const root = document.querySelector<HTMLElement>('.story-game');
    const world = document.querySelector<HTMLCanvasElement>('.story-game canvas.world');
    const caption = document.querySelector<HTMLElement>('.caption');
    if (!root || !world || !caption) throw new Error('no game on the page');
    const drawn = world.getBoundingClientRect();
    const frame = root.getBoundingClientRect();
    const scale = drawn.width / world.width;
    const origin = { left: drawn.left - frame.left, top: drawn.top - frame.top };
    const band = game.band();
    const onScreen = band && {
      left: origin.left + band.x * scale,
      right: origin.left + (band.x + band.w) * scale,
      top: origin.top + band.y * scale,
      bottom: origin.top + (band.y + band.h) * scale,
    };
    const pixels = (box: Box) => {
      const x = Math.max(0, Math.floor((box.left - origin.left) / scale));
      const y = Math.max(0, Math.floor((box.top - origin.top) / scale));
      const w = Math.min(world.width - x, Math.ceil((box.right - box.left) / scale));
      const h = Math.min(world.height - y, Math.ceil((box.bottom - box.top) / scale));
      return w > 0 && h > 0 ? world.getContext('2d')?.getImageData(x, y, w, h).data : undefined;
    };
    const untouched = (what: 'runner' | 'collectible', box: Box | null) => {
      if (!box || !onScreen) return null;
      const inside = {
        left: Math.max(box.left, onScreen.left),
        right: Math.min(box.right, onScreen.right),
        top: Math.max(box.top, onScreen.top),
        bottom: Math.min(box.bottom, onScreen.bottom),
      };
      if (inside.right <= inside.left || inside.bottom <= inside.top) return null;
      const drawnWith = (drawn: Drawn) => {
        game.redrawn(drawn);
        return pixels(inside);
      };
      const banded = drawnWith({});
      const fainter = drawnWith({ bandAlpha: 0.5 });
      const bare = drawnWith({ band: false });
      const without = drawnWith({ band: false, [what]: false });
      game.redrawn({});
      if (!banded || !fainter || !bare || !without) return null;
      const same = (a: Uint8ClampedArray, b: Uint8ClampedArray, i: number) =>
        a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2];
      let own = 0;
      let kept = 0;
      for (let i = 0; i < banded.length; i += 4) {
        if (same(bare, without, i)) continue;
        own++;
        if (same(banded, fainter, i)) kept++;
      }
      return own ? kept / own : null;
    };
    const dimmed = () => {
      if (!onScreen) return null;
      const drawnWith = (drawn: Drawn) => {
        game.redrawn({ runner: false, collectible: false, ...drawn });
        return pixels(onScreen);
      };
      const banded = drawnWith({});
      const bare = drawnWith({ band: false });
      const without = drawnWith({ band: false, objects: false });
      game.redrawn({});
      if (!banded || !bare || !without) return null;
      let own = 0;
      let changed = 0;
      for (let i = 0; i < banded.length; i += 4) {
        const differs = (a: Uint8ClampedArray, b: Uint8ClampedArray) =>
          a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2];
        const bandColour = Math.abs(bare[i] - 11) + Math.abs(bare[i + 1] - 12) + Math.abs(bare[i + 2] - 34) < 6;
        if (!differs(bare, without) || bandColour) continue;
        own++;
        if (differs(banded, bare)) changed++;
      }
      return own ? changed / own : null;
    };
    const style = document.createElement('style');
    style.textContent = '.story-game * { pointer-events: auto !important; }';
    document.head.append(style);
    const stacked = [...document.querySelectorAll('.labels .label.shown, .hud .toast.placed')].flatMap((over) => {
      const { left, right, top, bottom } = over.getBoundingClientRect();
      const hits = document.elementsFromPoint((left + right) / 2, (top + bottom) / 2);
      const above = hits.findIndex((hit) => over.contains(hit));
      const below = hits.indexOf(world);
      return below >= 0 && above > below ? [over.textContent ?? ''] : [];
    });
    style.remove();
    return {
      shown: !caption.classList.contains('dim') && getComputedStyle(caption).visibility === 'visible',
      band: onScreen,
      caption: {
        left: caption.offsetLeft,
        top: caption.offsetTop,
        right: caption.offsetLeft + caption.offsetWidth,
        bottom: caption.offsetTop + caption.offsetHeight,
      },
      untouched: {
        runner: untouched('runner', game.runner()),
        collectible: untouched('collectible', game.collectible()),
      },
      dimmed: dimmed(),
      stacked,
    };
  }, GAME_PROBE);

for (const { name, use } of VIEWPORTS) {
  test.describe(name, () => {
    test.use({ ...use, reducedMotion: 'reduce' });

    for (const id of stories) {
      test(`${id} draws the band behind the whole caption, over the level, under the runner, collectible, toast and labels`, async ({
        page,
      }) => {
        await page.goto(`/after/storybook/iframe.html?id=${id}&viewMode=story`);
        await page.locator('.caption').waitFor({ state: 'attached' });
        const { shown, band, caption, untouched, dimmed, stacked } = await measured(page);

        if (!shown) {
          expect(band, 'the band shows with no caption to sit behind').toBeNull();
          return;
        }
        expect(band, 'the caption shows without its band').not.toBeNull();
        const off =
          band &&
          Math.max(
            ...(['left', 'right', 'top', 'bottom'] as const).map((side) => Math.abs(band[side] - caption[side])),
          );
        expect(off, 'the band does not cover the caption’s box').toBeLessThanOrEqual(3);
        for (const [what, share] of Object.entries(untouched))
          if (share !== null) expect(share, `the band is drawn over the ${what}`).toBeGreaterThanOrEqual(KEPT);
        if (dimmed !== null)
          expect(dimmed, 'something the level draws each frame shows through the band').toBeGreaterThanOrEqual(DIMMED);
        expect(stacked, 'a label or toast is painted under the game canvas').toEqual([]);
      });
    }
  });
}
