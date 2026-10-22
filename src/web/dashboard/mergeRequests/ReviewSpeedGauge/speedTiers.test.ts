import { describe, expect, it } from 'vitest';
import { chartColors } from '../../../components/charts';
import { breakdownColors, gaugeBands, SPEED_TIERS, speedTier } from './speedTiers';

const colors = chartColors({ getPropertyValue: (token) => token });

describe('speedTier', () => {
  it('rates a median by the first tier it comes in under, fastest first', () => {
    expect(speedTier(3.9).label).toBe('Lightning');
    expect(speedTier(4).label).toBe('Fast');
    expect(speedTier(47).label).toBe('Steady');
    expect(speedTier(500).label).toBe('Thorough');
  });

  it('rates no merge requests as no rating at all, in the neutral status color', () => {
    expect(speedTier(0)).toMatchObject({ label: 'N/A', score: 0 });
    expect(speedTier(0).paint(colors)).toBe('--gl-status-neutral-icon-color');
  });

  it('paints each tier its own palette color, green for the fastest to red for the slowest', () => {
    expect(SPEED_TIERS.map(({ paint }) => paint(colors))).toEqual([
      '--gl-color-green-500',
      '--gl-color-blue-500',
      '--gl-color-purple-500',
      '--gl-color-orange-300',
      '--gl-color-orange-500',
      '--gl-color-red-500',
    ]);
  });

  it('keeps the palette color on a dark background, where the sequential steps flip', () => {
    const dark = chartColors({
      getPropertyValue: (token) => (token === '--gl-background-color-default' ? '#18171d' : token),
    });
    expect(speedTier(30).paint(dark)).toBe('--gl-color-orange-300');
  });
});

describe('gaugeBands', () => {
  it('runs from red at the slow end to green at the fast end, ending at the end of the dial', () => {
    const bands = gaugeBands(colors);
    expect(bands.at(0)?.[1]).toBe('--gl-color-red-500');
    expect(bands.at(-1)).toEqual([1, '--gl-color-green-500']);
  });
});

describe('breakdownColors', () => {
  it('names each bar by what it measures rather than by tier', () => {
    expect(breakdownColors(colors)).toEqual({
      fastest: '--gl-color-green-500',
      median: '--gl-color-blue-500',
      average: '--gl-color-purple-500',
      slowest: '--gl-color-orange-500',
    });
  });
});
