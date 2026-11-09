import { describe, expect, it } from 'vitest';
import { dotsOf, focusAt, marksOf, nearest } from '../../testing/stage';
import { backdropOf } from '../backdrop';
import { FIXTURE_YEAR, FIXTURES } from '../figureFixtures';
import { BG, TANUKI_ORANGE } from '../palette';
import { ROAD_LEVEL } from '../road';
import { ART, type StageMark, type StageMoment, stageGeometry } from '../stage';
import { storyFrames } from '../storyFrames';
import { worldOf } from '../world';
import { buildWithGitLabStage } from './buildWithGitLabStage';

const frames = storyFrames(FIXTURES.guardian.figures, {
  reader: FIXTURES.guardian.subject,
  gitlabYear: FIXTURE_YEAR,
});
const STAGES = frames.map(({ stage }) => stage);
const VILLAGE = frames.findIndex(({ id }) => id === 'build-with-gitlab');
const STAGE = STAGES[VILLAGE];

const pixelsAt = (moment: Partial<StageMoment> = {}) =>
  STAGE
    ? marksOf(STAGE, moment).flatMap((mark: StageMark) =>
        mark.kind === 'pixels' && mark.alpha >= 0.01
          ? mark.pixels.flatMap(({ x, y, colour, alpha = 1 }) =>
              alpha * mark.alpha >= 0.01 ? [{ x: mark.x / ART + x, y: mark.y / ART + y, colour }] : [],
            )
          : [],
      )
    : [];

const orange = ({ colour: [r, g, b] }: { colour: readonly number[] }) => r - g > 60 && r - b > 60;

const spanOf = (xs: readonly number[]) => Math.max(...xs) - Math.min(...xs);

describe('the village', () => {
  it.each([
    [1280, 720],
    [390, 844],
  ])('ends the road and the land inside the village at %i×%i, the stage blank below it', (width, height) => {
    const world = worldOf(STAGES, width);
    const village = world.rooms[VILLAGE];
    const land = backdropOf(STAGES, width);
    if (!village || !land) throw new Error('the village has no room on the road');
    expect(world.road?.end).toBe(village.row);
    expect(world.rooms.slice(VILLAGE + 1).filter(Boolean)).toEqual([]);

    const landAt = (row: number) => land.cells.subarray(row * land.columns, (row + 1) * land.columns).some(Boolean);
    const { middle, cell } = { ...stageGeometry(width, height), cell: world.cell };
    const screenBottom = village.row + Math.ceil((height - middle) / cell);
    expect(landAt(village.row)).toBe(true);
    for (let row = Math.min(screenBottom, village.row + 30); row < land.rows; row++) expect(landAt(row)).toBe(false);
  });

  it('lights one house orange, the reader’s, among a village of dark neighbours', () => {
    const pixels = pixelsAt().filter(({ colour }) => colour !== BG);
    const lit = pixels.filter(orange);
    expect(lit.length).toBeGreaterThan(0);
    expect(spanOf(lit.map(({ x }) => x))).toBeLessThanOrEqual(18);
    expect(spanOf(pixels.map(({ x }) => x))).toBeGreaterThanOrEqual(60);
  });

  it('puffs chimney smoke made of code glyphs, the reader’s orange, drifting with time and still when time stands', () => {
    const smokeAt = (time: number) =>
      (STAGE ? marksOf(STAGE, { time }) : []).flatMap((mark) =>
        mark.kind === 'text' && mark.alpha >= 0.01 ? [mark] : [],
      );
    const still = smokeAt(0);
    expect(still.length).toBeGreaterThan(0);
    expect(still.every(({ text }) => /^[{}<>/;01]$/.test(text))).toBe(true);
    expect(still.some(({ colour }) => colour === TANUKI_ORANGE)).toBe(true);
    expect(smokeAt(0)).toEqual(still);
    expect(smokeAt(2).map(({ x, y }) => [x, y])).not.toEqual(still.map(({ x, y }) => [x, y]));
  });

  it('lights the reader’s house first, then gathers the village around it as the room acts', () => {
    const drawn = (action: number) => pixelsAt({ action }).filter(({ colour }) => colour !== BG);
    expect(pixelsAt({ arrive: 0, action: 0 })).toEqual([]);
    expect(drawn(0).some(orange)).toBe(true);
    expect(spanOf(drawn(0).map(({ x }) => x))).toBeLessThanOrEqual(18);
    expect(spanOf(drawn(1).map(({ x }) => x))).toBeGreaterThanOrEqual(60);
  });

  it('is the same village for every reader, whatever their figures', () => {
    const villageOf = ({ figures, subject }: (typeof FIXTURES)['minimum']) => {
      const stage = storyFrames(figures, { reader: subject, gitlabYear: FIXTURE_YEAR }).find(
        ({ id }) => id === 'build-with-gitlab',
      )?.stage;
      return stage ? { ...stage, marks: marksOf(stage) } : undefined;
    };
    expect(villageOf(FIXTURES.minimum)).toEqual(villageOf(FIXTURES.maximum));
  });

  it('stands within its room, above the road’s line', () => {
    for (const mark of STAGE ? marksOf(STAGE) : []) {
      const points =
        mark.kind === 'pixels'
          ? mark.pixels.map(({ x, y }) => [mark.x + x * ART, mark.y + y * ART])
          : [[mark.x, mark.y]];
      for (const [x = 0, y = 0] of points) {
        expect(Math.abs(x)).toBeLessThanOrEqual(11);
        expect(y).toBeGreaterThanOrEqual(-13);
        expect(y).toBeLessThanOrEqual(ROAD_LEVEL);
      }
    }
  });
});

describe('the village’s focus', () => {
  it('rests the lead block on the lit window of the reader’s house', () => {
    const stage = buildWithGitLabStage();
    const lit = dotsOf(marksOf(stage).filter((mark) => mark.kind === 'pixels' && mark.colour === TANUKI_ORANGE));
    expect(lit.length).toBeGreaterThan(0);
    expect(nearest(focusAt(stage), lit)).toBeLessThanOrEqual(ART);
  });
});
