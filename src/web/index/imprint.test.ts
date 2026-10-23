import { describe, expect, it } from 'vitest';
import { ARCHETYPE_KEYS } from './archetype';
import { imprint, monthMarks, SHIMMER_DONE, SHIMMER_START, shimmerWave } from './imprint';

const QUIET_YEAR = { monthlyMerges: Array(12).fill(0), monthlyReviews: Array(12).fill(0) };

const symbolOf = (cells: ReturnType<typeof imprint>) => cells.filter(({ ring }) => !ring);

describe('the imprint', () => {
  it.each(ARCHETYPE_KEYS)(
    'draws the whole %s symbol, the same every time, in fewer cells than a full year',
    (archetype) => {
      const symbol = symbolOf(imprint({ archetype, ...QUIET_YEAR }, 400));
      expect(symbol.length).toBeGreaterThan(0);
      expect(symbol.length).toBeLessThan(400);
      expect(symbolOf(imprint({ archetype, ...QUIET_YEAR }, 400))).toEqual(symbol);
    },
  );
});

const PIONEER_YEAR = {
  monthlyMerges: [6, 12, 7, 5, 4, 6, 3, 2, 5, 4, 3, 2],
  monthlyReviews: [3, 2, 4, 6, 5, 3, 7, 1, 2, 3, 3, 2],
};

const pointsOf = (cells: { x: number; y: number }[]) => new Set(cells.map(({ x, y }) => `${x},${y}`));

describe('the imprint, fitted to the reader’s cells', () => {
  const readers = [...ARCHETYPE_KEYS, null].flatMap((archetype) =>
    [0, 1, 2, 7, 12, 60, 118, 212, 400].map((count) => [archetype, count] as const),
  );

  it.each(readers)('draws the %s imprint in exactly %i cells, each its own point on the stage', (archetype, count) => {
    const cells = imprint({ archetype, ...PIONEER_YEAR }, count);
    expect(cells).toHaveLength(count);
    expect(pointsOf(cells).size).toBe(count);
    expect(cells.every(({ x, y }) => Math.abs(x) <= 13 && Math.abs(y) <= 13)).toBe(true);
  });

  it('draws a single cell as the symbol', () => {
    expect(imprint({ archetype: 'pioneer', ...PIONEER_YEAR }, 1)).toMatchObject([{ ring: false }]);
  });

  it.each(ARCHETYPE_KEYS)('draws the %s symbol smaller, not sparser, for a small year', (archetype) => {
    const span = (cells: { y: number }[]) =>
      Math.max(...cells.map(({ y }) => y)) - Math.min(...cells.map(({ y }) => y));
    const small = symbolOf(imprint({ archetype, ...PIONEER_YEAR }, 59));
    const whole = symbolOf(imprint({ archetype, ...PIONEER_YEAR }, 400));
    const points = pointsOf(small);
    const touching = small.filter(({ x, y }) =>
      [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => (dx || dy) && points.has(`${x + dx},${y + dy}`))),
    );
    expect(span(small)).toBeLessThan(span(whole));
    expect(touching.length / small.length).toBeGreaterThanOrEqual(0.9);
  });

  it('gives the ring a share of a small year, so the months still show', () => {
    const cells = imprint({ archetype: 'guardian', ...PIONEER_YEAR }, 60);
    expect(cells.filter(({ ring }) => ring).length).toBeGreaterThanOrEqual(12);
  });

  it('draws only the ring when the archetype was withheld', () => {
    expect(symbolOf(imprint({ archetype: null, ...PIONEER_YEAR }, 212))).toEqual([]);
  });

  it('runs each cell along the shimmer’s axis from 0 to 1', () => {
    const cells = imprint({ archetype: 'artisan', ...PIONEER_YEAR }, 400);
    expect(cells.every(({ along }) => along >= 0 && along <= 1)).toBe(true);
  });
});

describe('the shimmer', () => {
  it('runs from before the first cell to past the last over its play', () => {
    expect(shimmerWave(0)).toBe(SHIMMER_START);
    expect(shimmerWave(1)).toBeCloseTo(SHIMMER_DONE);
    expect(shimmerWave(0.5)).toBeGreaterThan(SHIMMER_START);
  });
});

describe('the month marks', () => {
  it('marks a month mostly shipped as a square, one mostly reviewed as an x, and a quiet one as a dot', () => {
    expect(monthMarks([10, 2, 0, 5, ...Array(8).fill(0)], [3, 9, 0, 5, ...Array(8).fill(0)]).slice(0, 4)).toEqual([
      'square',
      'x',
      'dot',
      'square',
    ]);
  });

  it('calls a month quiet beside the busiest one, under an eighth of it', () => {
    expect(monthMarks([100, 11, 12, ...Array(9).fill(0)], Array(12).fill(0)).slice(0, 3)).toEqual([
      'square',
      'dot',
      'square',
    ]);
  });

  it('marks every month of a year with no work as quiet', () => {
    expect(monthMarks(Array(12).fill(0), Array(12).fill(0))).toEqual(Array(12).fill('dot'));
  });

  it('draws a busy shipped month as a square of four cells and a dot beside it, once the year has room', () => {
    const shipped = { monthlyMerges: Array(12).fill(5), monthlyReviews: Array(12).fill(0) };
    const ring = imprint({ archetype: 'mentor', ...shipped }, 118 + 12 * 5).filter(({ ring }) => ring);
    expect(ring).toHaveLength(60);
  });
});
