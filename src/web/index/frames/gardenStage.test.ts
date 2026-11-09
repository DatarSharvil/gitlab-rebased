import { describe, expect, it } from 'vitest';
import {
  dotsOf,
  focusAt,
  frameIndex,
  marksOf,
  nearest,
  SETTLED_MOMENT,
  storyStages,
  textsOf,
} from '../../testing/stage';
import { backdropOf } from '../backdrop';
import { EDGE_CASES, FIXTURES } from '../figureFixtures';
import { CANDLE, TANUKI_ORANGE } from '../palette';
import { ROAD_LEVEL } from '../road';
import { ART, artPixel, type FrameStage, stageAt, stageGeometry } from '../stage';
import { roomOnScreen, stageMotion } from '../stageTween';
import type { ProjectMerges } from '../storyFigures';
import { gardenStage } from './gardenStage';

const gardenOf = (projectMerges: ProjectMerges[]) => gardenStage({ projectMerges });

const flowersOf = (stage: FrameStage) =>
  (stage.marks?.(SETTLED_MOMENT) ?? []).flatMap((mark) => (mark.kind === 'pixels' ? [mark] : []));

const textMarksOf = (stage: FrameStage) => marksOf(stage).flatMap((mark) => (mark.kind === 'text' ? [mark] : []));

const widthOf = ({ pixels }: ReturnType<typeof flowersOf>[number]) =>
  Math.max(...pixels.map(({ x }) => x)) - Math.min(...pixels.map(({ x }) => x)) + 1;

describe('the garden’s stage', () => {
  it('grows one flower per project other than the camp’s', () => {
    expect(flowersOf(gardenOf(FIXTURES.guardian.figures.projectMerges))).toHaveLength(8);
    expect(flowersOf(gardenOf(FIXTURES.refactorer.figures.projectMerges))).toHaveLength(5);
  });

  it('sizes each flower by its project’s merged changes', () => {
    const widths = flowersOf(
      gardenOf([
        { name: 'camp', merged: 90 },
        { name: 'a', merged: 40 },
        { name: 'b', merged: 10 },
        { name: 'c', merged: 10 },
        { name: 'd', merged: 1 },
      ]),
    ).map(widthOf);
    expect(widths[0]).toBeGreaterThan(widths[1] ?? 0);
    expect(widths[1]).toBe(widths[2]);
    expect(widths[2]).toBeGreaterThan(widths[3] ?? 0);
  });

  it('keys a flower to a project', () => {
    expect(gardenOf(FIXTURES.guardian.figures.projectMerges).key?.lines).toEqual(['One flower = one project']);
  });

  it('grows at most nine flowers, counting the rest as more', () => {
    const stage = gardenOf(FIXTURES.maximum.figures.projectMerges);
    expect(flowersOf(stage)).toHaveLength(9);
    expect(stage.key?.lines).toEqual(['One flower = one project', '+50 more']);
  });

  it('names the biggest three with the biggest’s changes in orange, only the biggest on a phone', () => {
    const texts = textMarksOf(gardenOf(FIXTURES.guardian.figures.projectMerges));
    expect(texts.map(({ text }) => text)).toEqual(['gitlab', '5 changes', 'gitlab-ui', 'gitlab-docs']);
    expect(texts[0]?.colour).toEqual(TANUKI_ORANGE);
    const phone = stageAt(gardenOf(FIXTURES.guardian.figures.projectMerges), true);
    expect(phone && textMarksOf(phone).map(({ text }) => text)).toEqual(['gitlab', '5 changes']);
  });

  it('never names a private project', () => {
    const texts = textsOf(
      gardenOf([
        { name: 'camp', merged: 20 },
        { name: null, merged: 9 },
        { name: 'handbook', merged: 4 },
        { name: null, merged: 2 },
      ]),
    );
    expect(texts).toEqual(['handbook']);
  });

  it.each([
    ['only the camp', FIXTURES.minimum.figures.projectMerges],
    ['nothing merged', EDGE_CASES.nothingMerged.projectMerges],
  ])('leaves the garden bare with %s', (_, projectMerges) => {
    const stage = gardenOf(projectMerges);
    expect(marksOf(stage)).toEqual([]);
    expect(stage.key).toBeUndefined();
    expect(stage.ground).toBe('field');
    expect(stage.clearing).toBeUndefined();
  });

  it('clears the field above its tallest flower', () => {
    const five = gardenOf(FIXTURES.refactorer.figures.projectMerges);
    const top = Math.min(...flowersOf(five).flatMap(({ y, pixels }) => pixels.map((pixel) => y + pixel.y * ART)));
    expect(five.clearing?.up).toBeGreaterThan(ROAD_LEVEL - top);
    expect(five.clearing?.up).toBeGreaterThan(five.clearing?.down ?? 0);
  });

  it('holds still at time zero and sways with time', () => {
    const { projectMerges } = FIXTURES.guardian.figures;
    expect(marksOf(gardenOf(projectMerges))).toEqual(marksOf(gardenOf(projectMerges)));
    expect(marksOf(gardenOf(projectMerges), { time: 2.1 })).not.toEqual(marksOf(gardenOf(projectMerges)));
  });

  it('grows the flowers in as the reader arrives, none before', () => {
    const stage = gardenOf(FIXTURES.guardian.figures.projectMerges);
    expect(flowersOf(stage).length).toBeGreaterThan(0);
    expect(stage.marks?.({ ...SETTLED_MOMENT, action: 0 })).toEqual([]);
  });

  it('stays in its field, clear of the road beside it, swaying or not', () => {
    for (const { projectMerges } of Object.values(FIXTURES).map(({ figures }) => figures)) {
      for (const time of [0, 0.9, 2.8, 4.7]) {
        for (const mark of marksOf(gardenOf(projectMerges), { time })) {
          const xs = mark.kind === 'pixels' ? mark.pixels.map(({ x }) => mark.x + (x + 1) * ART) : [mark.x];
          const ys = mark.kind === 'pixels' ? mark.pixels.map(({ y }) => mark.y + y * ART) : [mark.y];
          expect(Math.max(...xs.map(Math.abs))).toBeLessThanOrEqual(6.6);
          expect(Math.min(...ys)).toBeGreaterThanOrEqual(-13);
          expect(Math.max(...ys)).toBeLessThanOrEqual(ROAD_LEVEL);
        }
      }
    }
  });
});

describe('the garden’s clearing in the land', () => {
  const { figures } = FIXTURES.guardian;
  const stages = storyStages(figures);
  const index = frameIndex(figures, 'garden');

  const landUnder = (width: number, height: number) => {
    const geometry = stageGeometry(width, height);
    const motion = stageMotion(stages, index, 1, geometry, true);
    const stage = stageAt(stages[index], geometry.mobile);
    const origin = roomOnScreen(motion, index, stages[index], geometry);
    const land = backdropOf(stages, width);
    const { walk } = motion;
    const room = walk?.world.rooms[index];
    if (!stage || !origin || !land || !walk || !room) throw new Error('the garden is not on the road');
    const { cell } = walk.world;
    const inkAt = (x: number, y: number) => {
      const [column, row] = [Math.floor(x / cell), Math.floor(walk.camera + (y - geometry.middle) / cell)];
      return land.cells[row * land.columns + column] ?? 0;
    };
    const pixel = artPixel(geometry);
    const flowers = flowersOf(stage).flatMap((mark) =>
      mark.pixels.map(({ x, y }) => ({
        left: Math.round(origin.x + mark.x * geometry.unit) + x * pixel,
        top: Math.round(origin.y + mark.y * geometry.unit) + y * pixel,
      })),
    );
    const onLand = flowers.filter(({ left, top }) =>
      [0, pixel - 1].some((dx) => [0, pixel - 1].some((dy) => inkAt(left + dx, top + dy) > 0)),
    );
    return onLand;
  };

  it.each([
    [320, 568],
    [390, 844],
    [430, 932],
    [1024, 768],
    [1280, 720],
    [1440, 900],
    [1920, 1080],
  ])('clears the land under every flower at %i×%i', (width, height) => {
    expect(landUnder(width, height)).toEqual([]);
  });
});

describe('the garden’s focus', () => {
  it('rests the lead block on the biggest flower’s head', () => {
    const stage = gardenStage(FIXTURES.guardian.figures);
    const core = dotsOf(marksOf(stage)).filter(({ colour }) => colour === CANDLE);
    expect(core.length).toBeGreaterThan(0);
    expect(nearest(focusAt(stage), core)).toBeLessThanOrEqual(ART);
  });

  it('rests on the bare soil when nothing grows', () => {
    expect(focusAt(gardenStage({ projectMerges: [] }))?.y).toBe(ROAD_LEVEL);
  });
});
