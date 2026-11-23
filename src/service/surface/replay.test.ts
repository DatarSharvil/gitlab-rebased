import { describe, expect, it } from 'vitest';
import { replayOf } from './replay';

const STORED = { state: 'stored', at: '/a-viewer/2026', of: 9 } as const;

const drawing = (...draws: number[]) => {
  let drawn = 0;

  return () => draws[drawn++ % draws.length] ?? 0;
};

const pausesOf = (draws: number[], of = 9) => replayOf({ ...STORED, of }, drawing(...draws)).map(({ after }) => after);

describe('replaying a year already gathered', () => {
  it('sends the states a real run sends, a set at a time, and ends on the stored answer', () => {
    expect(replayOf(STORED, drawing(0.5)).map(({ run }) => run)).toEqual([
      ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((sets) => ({ state: 'running', sets, of: 9 })),
      STORED,
    ]);
  });

  it('shows its first state at once', () => {
    expect(pausesOf([0.5])[0]).toBe(0);
  });

  it('spreads even draws evenly across seven seconds', () => {
    expect(pausesOf([0.5]).slice(1)).toEqual([700, 700, 700, 700, 700, 700, 700, 700, 700, 700]);
  });

  it('keeps uneven draws uneven, lengthening them to fill seven seconds', () => {
    expect(pausesOf([0.75, 0.75, 0.75, 0.75, 0.75, 0.25, 0.25, 0.25, 0.25, 0.25]).slice(1)).toEqual([
      750, 750, 750, 750, 750, 650, 650, 650, 650, 650,
    ]);
  });

  it('shortens draws that would take longer than seven seconds', () => {
    expect(pausesOf([0.9]).slice(1)).toEqual([700, 700, 700, 700, 700, 700, 700, 700, 700, 700]);
  });

  it('lengthens a short draw more than a long one, so that no pause passes 0.8 s', () => {
    expect(pausesOf([0, 0.999]).slice(1)).toEqual([600, 800, 600, 800, 600, 800, 600, 800, 600, 800]);
  });

  it('keeps every pause within 0.4–0.8 s where so few sets cannot fill seven seconds', () => {
    expect(pausesOf([0.5], 2)).toEqual([0, 800, 800, 800]);
  });
});
