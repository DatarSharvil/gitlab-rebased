import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { type StorybookIndex, visualShots } from '~/web/testing/visualShots';
import { builtFor, type Side } from './visual';

const indexOf = (side: Side): StorybookIndex =>
  JSON.parse(readFileSync(`${builtFor(side, 'storybook')}/index.json`, 'utf8'));

const cardsOf = (side: Side): string[] => {
  const directory = builtFor(side, 'cards');
  return existsSync(directory) ? readdirSync(directory) : [];
};

type Held = Record<Side, Set<string>>;

const STORIES: Held = {
  before: new Set(visualShots(indexOf('before'))),
  after: new Set(visualShots(indexOf('after'))),
};
const CARDS: Held = { before: new Set(cardsOf('before')), after: new Set(cardsOf('after')) };

const expectOnBothSides = (held: Held, name: string) => {
  expect(held.before.has(name), `the base has no ${name}, so there is nothing to compare it with`).toBe(true);
  expect(held.after.has(name), `this tree has no ${name} any more`).toBe(true);
};

const expectSame = async (name: string, before: Buffer, after: Buffer) => {
  if (before.equals(after)) return;
  const expected = test.info().snapshotPath(name);
  await mkdir(dirname(expected), { recursive: true });
  await writeFile(expected, before);
  expect(after).toMatchSnapshot(name);
};

interface Channel {
  once: (event: string, listener: () => void) => void;
  emit: (event: string, payload: unknown) => void;
}

// A canvas keeps the fallback face it drew text in before a web font loaded.
const remounted = (page: Page, storyId: string) =>
  page.evaluate(async (storyId) => {
    await Promise.all([...document.fonts].map((face) => face.load()));
    const channel: Channel = Reflect.get(window, '__STORYBOOK_ADDONS_CHANNEL__');
    await new Promise<void>((done) => {
      channel.once('storyRendered', done);
      channel.emit('forceRemount', { storyId });
    });
  }, storyId);

const FIXED_AT = new Date('2026-12-01T12:00:00Z');

const chartSizes = (page: Page) =>
  page
    .locator('[_echarts_instance_] canvas')
    .evaluateAll((canvases: HTMLCanvasElement[]) => canvases.map(({ width, height }) => `${width}x${height}`).join());

// ECharts times its animations by Date, so under a fixed clock a chart holds its first frame.
const chartsFinished = async (page: Page) => {
  if ((await page.locator('[_echarts_instance_]').count()) === 0) return;
  const reads: string[] = [];
  await expect
    .poll(
      async () => {
        reads.push(await chartSizes(page));
        return reads.at(-1) === reads.at(-2);
      },
      { intervals: [250], message: 'the charts never stopped resizing' },
    )
    .toBe(true);
  await page.clock.setFixedTime(FIXED_AT.getTime() + 60_000);
};

const SETTLES_WITHIN = 10;

const settled = async (page: Page, what: string): Promise<Buffer> => {
  let last = await page.screenshot({ fullPage: true, animations: 'disabled' });
  for (let shot = 1; shot < SETTLES_WITHIN; shot++) {
    const next = await page.screenshot({ fullPage: true, animations: 'disabled' });
    if (next.equals(last)) return next;
    last = next;
  }
  throw new Error(`${what} still changed after ${SETTLES_WITHIN} screenshots`);
};

const shot = async (page: Page, side: Side, id: string): Promise<Buffer> => {
  await page.clock.setFixedTime(FIXED_AT);
  await page.goto(`/${side}/storybook/iframe.html?id=${id}&viewMode=story`);
  await page.locator('body.sb-show-main, body.sb-show-errordisplay').waitFor({ state: 'attached' });
  await expect(page.locator('body'), `${id} threw on the ${side} side`).not.toHaveClass(/sb-show-errordisplay/);
  await remounted(page, id);
  await chartsFinished(page);
  return settled(page, `${id} on the ${side} side`);
};

for (const id of visualShots(indexOf('before'), indexOf('after'))) {
  test(id, async ({ page }) => {
    expectOnBothSides(STORIES, id);
    await expectSame(`${id}.png`, await shot(page, 'before', id), await shot(page, 'after', id));
  });
}

for (const card of new Set([...CARDS.before, ...CARDS.after])) {
  test(`og card ${card}`, async () => {
    expectOnBothSides(CARDS, card);
    const read = (side: Side) => readFileSync(`${builtFor(side, 'cards')}/${card}`);
    await expectSame(card, read('before'), read('after'));
  });
}
