import { describe, expect, it } from 'vitest';
import { placed } from '../../testing/stage';
import { type StageMark, stageCells } from '../stage';
import { FIXTURES } from './figureFixtures';
import { rhythmStage } from './rhythmStage';

const ORANGE = [255, 138, 58];

const stageFor = (monthly: number[]) =>
  rhythmStage(stageCells(monthly.reduce((sum, merged) => sum + merged, 0)), monthly);

const MARCH_PEAK = [2, 3, 8, 4, 3, 2, 1, 3, 4, 2, 1, 1];

describe('the rhythm stage', () => {
  it('stacks each month’s merges in a column two squares wide, January on the left, growing up from the base', () => {
    const cells = placed(stageFor([3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]));
    const january = cells.filter(({ x }) => x < 0);
    const december = cells.filter(({ x }) => x > 0);
    expect([january.length, december.length]).toEqual([3, 2]);
    const base = Math.max(...cells.map(({ y }) => y));
    expect(new Set(january.map(({ x }) => x)).size).toBe(2);
    expect(january.filter(({ y }) => y === base)).toHaveLength(2);
    expect(january.some(({ y }) => y < base)).toBe(true);
    expect(december.every(({ y }) => y === base)).toBe(true);
    expect(Math.min(...december.map(({ x }) => x))).toBeGreaterThan(Math.max(...january.map(({ x }) => x)));
    expect(new Set(cells.map(({ scale }) => scale)).size).toBe(1);
  });

  it('raises a sun from behind the peak month’s column as it heats up, never over a square', () => {
    const stage = stageFor(MARCH_PEAK);
    const sunAt = (action: number) =>
      stage
        .marks?.({ arrive: 1, action, time: 0 })
        .find((mark): mark is Extract<StageMark, { kind: 'sun' }> => mark.kind === 'sun');
    const march = placed(stage, 1).filter(({ x }) => x >= -8.5 && x <= -6.5);
    const columnTop = Math.min(...march.map(({ y, scale }) => y - scale / 2));

    expect(sunAt(0.3)).toBeUndefined();
    const risen = sunAt(1);
    expect(risen?.x).toBe(-7.5);
    expect(risen?.horizon).toBeCloseTo(columnTop);
    expect((risen?.y ?? 0) + (risen?.radius ?? 0)).toBeLessThan(columnTop);
    expect(sunAt(0.6)?.y ?? 0).toBeGreaterThan(risen?.y ?? 0);
    expect(stageFor(Array(12).fill(0)).marks).toBeUndefined();
  });

  it('caps every month that has merges with snow, as wide as its column, as the rock arrives', () => {
    const stage = stageFor([2, 0, 8, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
    const capsAt = (arrive: number) =>
      (stage.marks?.({ arrive, action: 1, time: 0 }) ?? []).filter(
        (mark): mark is Extract<StageMark, { kind: 'sprite' }> => mark.kind === 'sprite',
      );
    const caps = capsAt(1);
    expect(caps.map(({ x }) => x)).toEqual([-11.5, -7.5, 10.5]);
    const march = placed(stage, 1).filter(({ x }) => x >= -8.5 && x <= -6.5);
    const top = Math.min(...march.map(({ y, scale }) => y - scale / 2));
    expect(caps[1]?.y).toBeLessThan(top);
    expect(caps.every(({ alpha }) => alpha === 1)).toBe(true);
    expect(capsAt(0.4).every(({ alpha }) => alpha === 0)).toBe(true);
  });

  it('keeps the stage on the right of the copy', () => {
    expect(stageFor(MARCH_PEAK).side).toBe('right');
  });

  it('colours every month orange and heats the peak month as the frame plays', () => {
    const stage = stageFor(MARCH_PEAK);
    const start = placed(stage, 0);
    expect(new Set(start.map(({ colour }) => colour.join()))).toEqual(new Set([ORANGE.join()]));

    const settled = placed(stage, 1);
    const hot = settled.filter(({ x }) => x >= -8.5 && x <= -6.5);
    expect(hot).toHaveLength(MARCH_PEAK[2] ?? 0);
    for (const { colour } of hot) {
      expect(colour[0]).toBeCloseTo(255);
      expect(colour[1]).toBeCloseTo(138 + (230 - 138) * 0.85);
      expect(colour[2]).toBeCloseTo(58 + (212 - 58) * 0.85);
    }
    const cool = settled.filter(({ x }) => x < -8.5 || x > -6.5);
    expect(new Set(cool.map(({ colour }) => colour.join()))).toEqual(new Set([ORANGE.join()]));
  });

  it('lets each column breathe on its own beat while the story plays, and holds still under reduced motion', () => {
    const stage = stageFor(MARCH_PEAK);
    expect(new Set(placed(stage).map(({ alpha }) => alpha))).toEqual(new Set([1]));
    const breathing = placed(stage, 1, 2);
    const january = breathing.find(({ x }) => x < -10.5);
    const february = breathing.find(({ x }) => x > -10.5 && x < -8.5);
    expect(january?.alpha).toBeCloseTo(0.88 + 0.12 * Math.sin(3.2));
    expect(february?.alpha).toBeCloseTo(0.88 + 0.12 * Math.sin(3.2 - 0.7));
  });

  it('lands the lead block on the top of the peak month, wherever the peak falls', () => {
    const stage = stageFor([4, 5, 6, 5, 7, 11, 3, 4, 6, 6, 5, 4]);
    const cells = placed(stage);
    const landing = cells[stage.lead as number];
    const june = cells.filter(({ x }) => x >= -2 && x <= -1);
    expect(landing?.y).toBe(Math.min(...june.map(({ y }) => y)));
    expect(landing?.x).toBeGreaterThanOrEqual(-2);
    expect(landing?.x).toBeLessThanOrEqual(-1);
  });

  it('fits a peak of 186 merges, four to a square, under the stage’s top', () => {
    const { monthlyMerges, totalMergedMRs } = FIXTURES.maximum.figures;
    const cells = stageCells(totalMergedMRs);
    const stage = rhythmStage(cells, monthlyMerges);
    const out = placed(stage);
    expect(cells.perCell).toBe(4);
    expect(out[stage.lead as number]?.y).toBe(Math.min(...out.map(({ y }) => y)));
  });

  it('narrows the squares of every column when one month holds every merge', () => {
    const stage = stageFor([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 400]);
    const out = placed(stage);
    expect(out).toHaveLength(400);
    expect(Math.min(...out.map(({ y }) => y))).toBeGreaterThanOrEqual(-13);
    expect(Math.min(...out.map(({ x, scale }) => x - scale / 2))).toBeGreaterThanOrEqual(22 - 12.5);
    expect(Math.max(...out.map(({ x, scale }) => x + scale / 2))).toBeLessThanOrEqual(11.5);
    expect(out[0]?.scale).toBeLessThan(0.8);
  });

  it.each(Object.entries(FIXTURES))(
    'fits the %s reader’s year inside the stage, one cell per stage cell',
    (_, fixture) => {
      const { monthlyMerges, totalMergedMRs } = fixture.figures;
      const cells = stageCells(totalMergedMRs);
      const out = placed(rhythmStage(cells, monthlyMerges));
      expect(out).toHaveLength(cells.count);
      for (const { x, y } of out) {
        expect(Math.abs(x)).toBeLessThanOrEqual(12.5);
        expect(y).toBeGreaterThanOrEqual(-13);
        expect(y).toBeLessThanOrEqual(7.5);
      }
    },
  );

  it('says in its key what a mountain and a rock mean', () => {
    expect(stageFor(MARCH_PEAK).key?.lines.map(({ text }) => text)).toEqual([
      'each mountain is a month',
      'each rock is one merge request',
    ]);
  });

  it('letters the months under their columns as the cells arrive', () => {
    const marks = (stageFor(MARCH_PEAK).marks?.({ arrive: 1, action: 1, time: 0 }) ?? []).filter(
      (mark) => mark.kind === 'text',
    );
    expect(marks.map(({ text }) => text).join('')).toBe('JFMAMJJASOND');
    const steps = marks.slice(1).map(({ x }, index) => x - (marks[index]?.x ?? 0));
    expect(new Set(steps)).toEqual(new Set([2]));
    expect(marks[0]?.alpha).toBeCloseTo(0.85);
    expect(stageFor(MARCH_PEAK).marks?.({ arrive: 0, action: 0, time: 0 })[0]?.alpha).toBe(0);
  });

  it('describes the columns for readers who cannot see them', () => {
    expect(stageFor(MARCH_PEAK).label).toBe(
      'Twelve mountains of rock, one for each month, each rock is one merge request; March is the tallest, with 8 merge requests',
    );
    const { monthlyMerges, totalMergedMRs } = FIXTURES.maximum.figures;
    expect(rhythmStage(stageCells(totalMergedMRs), monthlyMerges).label).toBe(
      'Twelve mountains of rock, one for each month, each rock is 4 merge requests; March is the tallest, with 186 merge requests',
    );
  });
});
