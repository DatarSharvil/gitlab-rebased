import { describe, expect, it } from 'vitest';
import { chartTheme } from '../../components/charts';
import { breakdownColors, gaugeBands, mergeTimeBins, SPEED_TIERS, speedTier } from './speedTiers';

const theme = chartTheme('light', (tile) => tile);

describe('speedTier', () => {
  it('rates a median by the first tier it comes in under, fastest first', () => {
    expect(speedTier(3.9).label).toBe('Lightning');
    expect(speedTier(4).label).toBe('Fast');
    expect(speedTier(47).label).toBe('Steady');
    expect(speedTier(500).label).toBe('Thorough');
  });

  it('rates no merge requests as no rating at all, in the muted chart colour', () => {
    expect(speedTier(0)).toMatchObject({ label: 'N/A', score: 0 });
    expect(speedTier(0).paint(theme)).toBe('#646163');
  });

  it('paints each tier its own hue, green for the fastest to red for the slowest', () => {
    expect(SPEED_TIERS.map(({ paint }) => paint(theme))).toEqual([
      '#0d8070',
      '#1f73ca',
      '#7862c8',
      '#e95f21',
      '#c74816',
      '#de1d4b',
    ]);
  });

  it('paints a tier at the dark surface’s step on the dark surface', () => {
    expect(speedTier(30).paint(chartTheme('dark', (tile) => tile))).toBe('#f7b951');
  });
});

describe('mergeTimeBins', () => {
  it('counts each merge time in the first tier it comes in under, keeping empty tiers', () => {
    expect(mergeTimeBins([0, 0.5, 3.9, 4, 11, 30, 47.9, 48, 500]).map(({ label, count }) => [label, count])).toEqual([
      ['Lightning', 3],
      ['Fast', 2],
      ['Quick', 0],
      ['Steady', 2],
      ['Moderate', 1],
      ['Thorough', 1],
    ]);
  });

  it('has no bins when nothing was merged', () => {
    expect(mergeTimeBins([])).toEqual([]);
  });
});

describe('gaugeBands', () => {
  it('runs from red at the slow end to green at the fast end, ending at the end of the dial', () => {
    const bands = gaugeBands(theme);
    expect(bands.at(0)?.[1]).toBe('#de1d4b');
    expect(bands.at(-1)).toEqual([1, '#0d8070']);
  });
});

describe('breakdownColors', () => {
  it('names each bar by what it measures rather than by tier', () => {
    expect(breakdownColors(theme)).toEqual({
      fastest: '#0d8070',
      median: '#1f73ca',
      average: '#7862c8',
      slowest: '#c74816',
    });
  });
});
