import { describe, expect, it } from 'vitest';
import {
  figureSpan,
  focusAt,
  frameIndex,
  marksOf,
  SETTLED_MOMENT,
  storyStages,
  textsOf,
  trespasses,
  trespassingMarks,
  VIEWPORTS,
} from '../../testing/stage';
import { EDGE_CASES, FIXTURES } from '../figureFixtures';
import { BG, INK } from '../palette';
import { ROAD_LEVEL } from '../road';
import { ART, CELL, type FrameStage, type StageMark, stageAt } from '../stage';
import { heartsStage } from './heartsStage';

type Heart = Extract<StageMark, { kind: 'heart' }>;
type Pixels = Extract<StageMark, { kind: 'pixels' }>;

const people = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ username: `person${index}`, exchanges: 40 - index * 3 }));

const hearts = (marks: readonly StageMark[]) => marks.filter((mark): mark is Heart => mark.kind === 'heart');
const pixelsOf = (marks: readonly StageMark[]) => marks.filter((mark): mark is Pixels => mark.kind === 'pixels');
const crowdOf = (stage: FrameStage) => [...(stage.marks?.(SETTLED_MOMENT) ?? [])];
const figures = (marks: readonly StageMark[]) => pixelsOf(marks).filter(({ colour }) => colour !== BG);

describe('the hearts’ stage', () => {
  it('draws one person with one heart per teammate', () => {
    const marks = marksOf(heartsStage({ uniqueCollaborators: 9, topCollaborators: people(9) }));
    expect(figures(marks)).toHaveLength(9);
    expect(hearts(marks)).toHaveLength(9);
  });

  it('draws at most 24 people, and says so in the key', () => {
    const stage = heartsStage({ uniqueCollaborators: 40, topCollaborators: people(24) });
    expect(figures(marksOf(stage))).toHaveLength(24);
    expect(stage.key?.lines).toEqual(['Your 24 closest teammates', 'Bigger heart = more of your reviews']);
  });

  it('keys one person to one teammate up to 24', () => {
    expect(heartsStage({ uniqueCollaborators: 3, topCollaborators: people(3) }).key).toEqual({
      lines: ['One person = one teammate', 'Bigger heart = more of your reviews'],
    });
  });

  it('gives the biggest heart to the closest teammate, nearest the middle', () => {
    const above = hearts(marksOf(heartsStage({ uniqueCollaborators: 24, topCollaborators: people(24) })));
    const sizes = above.map(({ size }) => size);
    expect(sizes[0]).toBe(Math.max(...sizes));
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(Math.abs(above[0]?.x ?? 99)).toBeLessThan(Math.max(...above.map(({ x }) => Math.abs(x))));
  });

  it('gives teammates beyond the closest list the smallest heart', () => {
    const above = hearts(marksOf(heartsStage({ uniqueCollaborators: 5, topCollaborators: people(2) })));
    const smallest = Math.min(...above.map(({ size }) => size));
    expect(above.slice(2).every(({ size }) => size === smallest)).toBe(true);
    expect(above[0]?.size).toBeGreaterThan(smallest);
  });

  it('draws the closest few in ink and never writes a name', () => {
    const stage = heartsStage({ uniqueCollaborators: 9, topCollaborators: people(9) });
    const inks = figures(marksOf(stage)).map(({ pixels }) => pixels[0]?.colour);
    expect(inks.slice(0, 3)).toEqual([INK, INK, INK]);
    expect(inks[3]).not.toEqual(INK);
    expect(textsOf(stage)).toEqual(['40 exchanges']);
  });

  it('counts the closest teammate’s exchanges beneath them, once they have any', () => {
    const counts = crowdOf(heartsStage({ uniqueCollaborators: 4, topCollaborators: people(4) })).filter(
      (mark) => mark.kind === 'text',
    );
    expect(counts.map(({ x }) => x)).toEqual([
      hearts(marksOf(heartsStage({ uniqueCollaborators: 4, topCollaborators: people(4) })))[0]?.x,
    ]);
    expect(textsOf(heartsStage({ uniqueCollaborators: 2, topCollaborators: [] }))).toEqual([]);
  });

  it('counts the closest teammate’s exchanges below the whole crowd', () => {
    const wide = heartsStage(FIXTURES.maximum.figures);
    for (const stage of [wide, { ...wide, ...wide.narrow }]) {
      const crowd = crowdOf(stage);
      const [count] = crowd.filter((mark) => mark.kind === 'text');
      const lowest = Math.max(...figures(crowd).flatMap((mark) => mark.pixels.map(({ y }) => mark.y + (y + 1) * ART)));
      expect(count?.y).toBeGreaterThan(lowest + 0.5);
    }
  });

  it.each([
    { width: 320, height: 568 },
    { width: 360, height: 640 },
    { width: 390, height: 844 },
    { width: 430, height: 932 },
  ])('spreads a full crowd across nine tenths of a $width×$height phone', (phone) => {
    const year = FIXTURES.maximum.figures;
    const { left, right } = figureSpan(storyStages(year), frameIndex(year, 'hearts'), phone);
    expect((right - left) / phone.width).toBeGreaterThan(0.85);
  });

  it('asks the land for a clearing over the whole crowd, wide or narrow, and draws no dark patch of its own', () => {
    const wide = heartsStage(FIXTURES.maximum.figures);
    for (const stage of [wide, { ...wide, ...wide.narrow }]) {
      const top = Math.min(...hearts(crowdOf(stage)).map(({ y, size }) => y - (size * CELL) / 2));
      expect(wide.clearing?.up).toBeGreaterThan(ROAD_LEVEL - top);
    }
    expect(wide.scenery).toBeUndefined();
  });

  it('bobs the hearts with time and holds them still at time 0', () => {
    const stage = heartsStage(FIXTURES.maximum.figures);
    expect(marksOf(stage, { time: 0 })).toEqual(marksOf(stage, { time: 0 }));
    expect(hearts(marksOf(stage, { time: 1 }))[0]?.y).not.toBe(hearts(marksOf(stage, { time: 0 }))[0]?.y);
  });

  it('pops the hearts in as the room acts', () => {
    const stage = heartsStage(FIXTURES.maximum.figures);
    expect(hearts(marksOf(stage, { action: 0 })).every(({ alpha }) => alpha === 0)).toBe(true);
  });

  it('leaves an empty road and no key without teammates', () => {
    const stage = heartsStage({ uniqueCollaborators: 0, topCollaborators: [] });
    expect(marksOf(stage)).toEqual([]);
    expect(stage.key).toBeUndefined();
  });

  it.each(Object.entries({ ...FIXTURES, nothingMerged: { figures: EDGE_CASES.nothingMerged } }))(
    'stays within its room for %s',
    (_, { figures: year }) => {
      for (const mark of marksOf(heartsStage(year))) {
        const reach = mark.kind === 'heart' ? (mark.size * CELL) / 2 : 0;
        const pixels = mark.kind === 'pixels' ? mark.pixels : [{ x: 0, y: 0 }];
        for (const { x, y } of pixels) {
          expect(Math.abs(mark.x + x * ART) + reach).toBeLessThanOrEqual(11);
          expect(mark.y + y * ART - reach).toBeGreaterThanOrEqual(-13);
          expect(mark.y + y * ART).toBeLessThanOrEqual(9);
        }
      }
    },
  );

  it.each(Object.keys(FIXTURES) as (keyof typeof FIXTURES)[])(
    'sits beside the road, clear of it and of the copy, at every size, for %s',
    (fixture) => {
      expect(trespassingMarks(FIXTURES[fixture].figures, 'hearts')).toEqual({});
    },
  );

  it('sits clear of the road on the right too, where the crew comes before it', () => {
    const { figures: year } = FIXTURES.maximum;
    const index = frameIndex(year, 'hearts');
    const stages = storyStages(year).map((stage, at) =>
      at === index && stage ? { ...stage, side: 'right' as const } : stage,
    );
    for (const viewport of VIEWPORTS) expect(trespasses(stages, index, viewport)).toEqual([]);
  });
});

describe('the hearts’ focus', () => {
  it('rests the lead block on the biggest heart, on a desktop and a phone', () => {
    const stage = heartsStage(FIXTURES.guardian.figures);
    for (const mobile of [false, true]) {
      const shown = stageAt(stage, mobile);
      const hearts = marksOf(shown ?? stage).flatMap((mark) => (mark.kind === 'heart' ? [mark] : []));
      const biggest = hearts.reduce((best, heart) => (heart.size > best.size ? heart : best));
      const focus = focusAt(shown);
      expect(focus?.x).toBeCloseTo(biggest.x, 5);
      expect(focus?.y).toBeCloseTo(biggest.y, 1);
    }
  });
});
