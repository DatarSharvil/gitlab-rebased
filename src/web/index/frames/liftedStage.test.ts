import { describe, expect, it } from 'vitest';
import { placed } from '../../testing/stage';
import { type StageMark, stageCells } from '../stage';
import { SETTLED } from '../timeline';
import { liftedStage } from './liftedStage';

const settledMarks = (stage: ReturnType<typeof liftedStage>): readonly StageMark[] =>
  stage.marks?.({ ...SETTLED, time: 0 }) ?? [];

describe('the Lifted stage', () => {
  it('draws one dim square per review on a grid centred on the stage, beside the copy', () => {
    const stage = liftedStage(stageCells(212), 187, null);
    const marks = settledMarks(stage);
    expect(stage.side).toBe('right');
    expect(marks).toHaveLength(187);
    expect(marks[0]).toMatchObject({ kind: 'square', x: -8, y: -5, alpha: 0.2, colour: [255, 244, 234] });
    expect(marks[16]).toMatchObject({ x: 8, y: -5 });
    expect(marks[17]).toMatchObject({ x: -8, y: -4 });
    expect(marks[186]).toMatchObject({ x: 8, y: 5 });
  });

  it('lands the lead block on the first review', () => {
    expect(liftedStage(stageCells(212), 187, null).lead).toEqual({ x: -8, y: -5 });
  });

  it('steps every merge request cell out to a ring and fades it, so reviews can outnumber merged work', () => {
    const stage = liftedStage(stageCells(34), 103, null);
    const cells = placed(stage);
    expect(cells).toHaveLength(34);
    for (const cell of cells) {
      expect(Math.hypot(cell.x, cell.y)).toBeCloseTo(14.5);
      expect(cell.alpha).toBe(0);
    }
    expect(cells[0]).toMatchObject({ x: 14.5, y: 0 });
    expect(settledMarks(stage)).toHaveLength(103);
  });

  it('brings the reviews in as the frame arrives', () => {
    const stage = liftedStage(stageCells(212), 187, null);
    const marks = stage.marks?.({ arrive: 0, action: 0, time: 0 }) ?? [];
    expect(marks.every((mark) => mark.alpha === 0)).toBe(true);
  });

  it('keys the grid in plain words just under it, flush with its left edge', () => {
    expect(liftedStage(stageCells(212), 187, null).key).toEqual({
      x: -8.41,
      y: 6.9,
      lines: [{ text: 'each square is one review', swatch: { colour: [110, 108, 122], shape: 'square' } }],
    });
  });

  it('lets one square stand for several reviews in a heavy year, and says so', () => {
    const stage = liftedStage(stageCells(1_362), 903, null);
    const marks = settledMarks(stage);
    expect(marks).toHaveLength(301);
    for (const mark of marks) {
      expect(Math.abs(mark.x)).toBeLessThanOrEqual(13);
      expect(Math.abs(mark.y)).toBeLessThanOrEqual(13);
    }
    expect(stage.key?.lines[0]?.text).toBe('each square is 3 reviews');
    expect(stage.label).toBe('A grid of 301 dim squares, each for 3 reviews you gave');
  });

  it('describes the grid for readers who cannot see it', () => {
    expect(liftedStage(stageCells(212), 1, null).label).toBe('A grid of 1 dim square, one for each review you gave');
    expect(liftedStage(stageCells(212), 187, null).label).toBe(
      'A grid of 187 dim squares, one for each review you gave',
    );
  });

  it('lights the reviews that moved someone forward, spread through the grid, and keys and describes them', () => {
    const stage = liftedStage(stageCells(212), 10, 4);
    const marks = settledMarks(stage);

    expect(marks.flatMap((mark, index) => (mark.alpha === 1 ? [index] : []))).toEqual([2, 4, 7, 9]);
    expect(marks.filter((mark) => mark.alpha === 0.2)).toHaveLength(6);
    expect(stage.key?.lines[1]).toEqual({
      text: 'lit: it moved someone forward',
      swatch: { colour: [255, 244, 234], shape: 'square' },
    });
    expect(stage.label).toBe(
      'A grid of 10 dim squares, one for each review you gave, 4 of them lit for moving someone forward',
    );
  });

  it('lights a square for every few that moved someone forward, where one stands for several reviews', () => {
    const marks = settledMarks(liftedStage(stageCells(1_362), 903, 299));

    expect(marks.filter((mark) => mark.alpha === 1)).toHaveLength(100);
  });

  it.each([
    ['nobody moved forward', 0],
    ['the run could not count who moved forward', null],
  ])('lights nothing and keys only the reviews where %s', (_, moved) => {
    const stage = liftedStage(stageCells(212), 187, moved);

    expect(settledMarks(stage).every((mark) => mark.alpha === 0.2)).toBe(true);
    expect(stage.key?.lines).toHaveLength(1);
  });

  it('holds only the lead block, at the centre, and says so, for a year with no reviews', () => {
    const stage = liftedStage(stageCells(1), 0, null);
    expect(settledMarks(stage)).toEqual([]);
    expect(stage.key).toBeUndefined();
    expect(stage.lead).toEqual({ x: 0, y: 0 });
    expect(stage.label).toBe('No reviews this year, so the stage holds only the lead block');
  });
});
