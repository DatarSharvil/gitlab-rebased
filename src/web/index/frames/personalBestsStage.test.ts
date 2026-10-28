import { describe, expect, it } from 'vitest';
import { placed } from '../../testing/stage';
import { type StageMark, stageCells } from '../stage';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { personalBestsStage } from './personalBestsStage';

const PROTOTYPE = {
  fastestMergeHours: 14 / 60,
  medianMergeHours: 2.1 * 24,
  longestStreak: { days: 9, from: '2026-03-02', to: '2026-03-10' },
  medianStreakDays: 3,
  longestOpen: { days: 214 },
  medianOpenDays: 6,
};

const ORANGE = [255, 138, 58];
const WHITE = [255, 244, 234];

const settledMarks = (stage: ReturnType<typeof personalBestsStage>, action = 1): readonly StageMark[] =>
  stage.marks?.({ arrive: 1, action, time: 0 }) ?? [];

const squares = (marks: readonly StageMark[]) => marks.filter((mark) => mark.kind === 'square');
const texts = (marks: readonly StageMark[]) =>
  marks.flatMap((mark) => (mark.kind === 'text' && mark.alpha > 0.01 ? [mark.text] : []));

describe('the Personal bests stage', () => {
  it('sits on the left of the copy', () => {
    expect(personalBestsStage(stageCells(34), PROTOTYPE).side).toBe('left');
  });

  it('draws one track of twelve squares per best, the best in orange and the usual in white', () => {
    const marks = squares(settledMarks(personalBestsStage(stageCells(34), PROTOTYPE)));
    expect(marks).toHaveLength(36);
    expect(marks.filter((mark) => mark.colour.join() === ORANGE.join()).map(({ x, y }) => [x, y])).toEqual([
      [7.15, -5.6],
      [-3.25, 0],
      [3.25, 5.6],
    ]);
    expect(marks.filter((mark) => mark.colour.join() === WHITE.join()).map(({ x, y }) => [x, y])).toEqual([
      [-5.85, -5.6],
      [-5.85, 0],
      [-5.85, 5.6],
    ]);
  });

  it('labels each track with its name, best, usual and multiple once the track has lit', () => {
    const stage = personalBestsStage(stageCells(34), PROTOTYPE);
    expect(texts(settledMarks(stage))).toEqual([
      'FASTEST MERGE',
      '▲ 216× faster than usual',
      '14 min',
      'usual 2.1 days',
      'LONGEST STREAK',
      '▲ 3× your usual',
      '9 days',
      'usual 3 days',
      'LONGEST HAUL',
      '▲ 36× your usual',
      '214 days',
      'usual 6 days',
    ]);
    expect(texts(settledMarks(stage, 0))).toEqual(['FASTEST MERGE', 'LONGEST STREAK', 'LONGEST HAUL']);
  });

  it('lands the lead block on the fastest merge', () => {
    expect(personalBestsStage(stageCells(34), PROTOTYPE).lead).toEqual({ x: 7.15, y: -5.6 });
  });

  it('centres the tracks it can show, and lands on the first of them', () => {
    const stage = personalBestsStage(stageCells(0), EDGE_CASES.nothingMerged);
    expect(new Set(squares(settledMarks(stage)).map(({ y }) => y))).toEqual(new Set([0]));
    expect(stage.lead).toEqual({ x: -0.65, y: 0 });
    const two = personalBestsStage(stageCells(3), { ...PROTOTYPE, longestOpen: null });
    expect(new Set(squares(settledMarks(two)).map(({ y }) => y))).toEqual(new Set([-2.8, 2.8]));
  });

  it('works with a single cell: the tracks are marks, and the cells step aside', () => {
    const stage = personalBestsStage(stageCells(1), FIXTURES.minimum.figures);
    const out = placed(stage);
    expect(out).toHaveLength(1);
    expect(out[0]?.alpha).toBe(0);
    expect(Math.hypot(out[0]?.x ?? 0, out[0]?.y ?? 0)).toBeCloseTo(14.5);
    expect(squares(settledMarks(stage))).toHaveLength(36);
  });

  it('plants a flag on each best as it lights, its pennant clear of the best’s label', () => {
    const flags = (action: number) =>
      settledMarks(personalBestsStage(stageCells(34), PROTOTYPE), action).filter(
        (mark): mark is Extract<StageMark, { kind: 'sprite' }> => mark.kind === 'sprite',
      );
    expect(flags(0)).toEqual([]);
    const planted = flags(1);
    expect(planted.map(({ sprite }) => sprite)).toEqual(['pennant', 'flag', 'pennant']);
    expect(planted.every(({ colour, alpha }) => colour.join() === ORANGE.join() && alpha === 1)).toBe(true);
    expect(planted.map(({ y }) => y)).toEqual([-5.6 - 0.95, -0.95, 5.6 - 0.95]);
  });

  it('keys the tracks in plain words', () => {
    expect(personalBestsStage(stageCells(34), PROTOTYPE).key?.lines.map(({ text }) => text)).toEqual([
      'each trail runs from your usual to your best',
      'your usual',
      'your best',
    ]);
  });

  it('describes the bests for readers who cannot see them', () => {
    expect(personalBestsStage(stageCells(34), PROTOTYPE).label).toBe(
      'Your personal bests against your usual: fastest merge 14 min, usual 2.1 days, 216× faster than usual; longest streak 9 days, usual 3 days, 3× your usual; longest haul 214 days, usual 6 days, 36× your usual',
    );
  });

  it('holds only the lead block, and says so, when no best has a usual to compare with', () => {
    const stage = personalBestsStage(stageCells(0), { ...EDGE_CASES.nothingMerged, medianStreakDays: null });
    expect(settledMarks(stage)).toEqual([]);
    expect(stage.key).toBeUndefined();
    expect(stage.lead).toEqual({ x: 0, y: 0 });
    expect(stage.label).toBe('No personal bests to set against your usual yet, so the stage holds only the lead block');
  });
});
