import { describe, expect, it } from 'vitest';
import { bundleOf, CEILINGS } from './levelObjects';

describe('the count-to-objects rule', () => {
  it('holds the kit’s ceilings', () => {
    expect(CEILINGS).toEqual({ plank: 60, light: 60, letter: 60, block: 48, pillar: 14, house: 24, window: 16 });
  });

  it.each([
    ['plank', 59, { per: 1, count: 59 }],
    ['plank', 60, { per: 1, count: 60 }],
    ['plank', 61, { per: 2, count: 31 }],
    ['light', 59, { per: 1, count: 59 }],
    ['light', 60, { per: 1, count: 60 }],
    ['light', 61, { per: 2, count: 31 }],
    ['letter', 60, { per: 1, count: 60 }],
    ['letter', 61, { per: 2, count: 31 }],
    ['block', 47, { per: 1, count: 47 }],
    ['block', 48, { per: 1, count: 48 }],
    ['block', 49, { per: 2, count: 25 }],
    ['pillar', 13, { per: 1, count: 13 }],
    ['pillar', 14, { per: 1, count: 14 }],
    ['pillar', 15, { per: 2, count: 8 }],
    ['house', 23, { per: 1, count: 23 }],
    ['house', 24, { per: 1, count: 24 }],
    ['house', 25, { per: 2, count: 13 }],
    ['window', 15, { per: 1, count: 15 }],
    ['window', 16, { per: 1, count: 16 }],
    ['window', 17, { per: 2, count: 9 }],
  ] as const)('draws a %s per unit up to its ceiling and bundles past it, at %i units', (kind, units, bundle) => {
    expect(bundleOf(units, CEILINGS[kind])).toEqual(bundle);
  });

  it.each([
    [120, { per: 2, count: 60 }],
    [121, { per: 5, count: 25 }],
    [300, { per: 5, count: 60 }],
    [301, { per: 10, count: 31 }],
    [390, { per: 10, count: 39 }],
    [601, { per: 25, count: 25 }],
    [1501, { per: 50, count: 31 }],
    [3000, { per: 50, count: 60 }],
  ])('takes the smallest of 2, 5, 10, 25 and 50 that fits %i planks under 60', (units, bundle) => {
    expect(bundleOf(units, CEILINGS.plank)).toEqual(bundle);
  });

  it('keeps fifty per object past the largest bundle rather than hide units', () => {
    expect(bundleOf(3001, CEILINGS.plank)).toEqual({ per: 50, count: 61 });
  });

  it('draws nothing for nothing', () => {
    expect(bundleOf(0, CEILINGS.plank)).toEqual({ per: 1, count: 0 });
  });
});
