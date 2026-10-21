import { describe, expect, it } from 'vitest';
import { trendSeries } from './trendSeries';

describe('trendSeries', () => {
  it('lays every role on one axis, each category once and in order, at zero where a role has none', () => {
    expect(
      trendSeries({
        assigned: [
          ['16.0', 2],
          ['18.0', 1],
        ],
        authored: [['17.0', 4]],
      }),
    ).toStrictEqual({
      categories: ['16.0', '17.0', '18.0'],
      data: { assigned: [2, 0, 1], authored: [0, 4, 0] },
    });
  });

  it('orders numbered categories by their number', () => {
    expect(trendSeries({ assigned: [[10, 1]], authored: [[2, 3]] }).categories).toStrictEqual(['2', '10']);
  });
});
