import { describe, expect, it } from 'vitest';
import { bundleOf, CEILINGS, framesOf, objectsOf, objectsWithin } from './levelObjects';

describe('the count-to-objects rule', () => {
  it('holds the kit’s ceilings', () => {
    expect(CEILINGS).toEqual({
      plank: 60,
      light: 60,
      letter: 60,
      block: 48,
      pillar: 14,
      house: 24,
      window: 16,
      frame: 20,
      stamp: 60,
      easel: 10,
    });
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

describe('the objects the runner climbs', () => {
  it.each([
    [2400, 'block', { per: 50, count: 48 }],
    [2401, 'block', { per: 100, count: 25 }],
    [6200, 'block', { per: 150, count: 42 }],
    [4800, 'plank', { per: 100, count: 48 }],
  ] as const)('bundle %i units in fifties until the %ss fit under the ceiling', (units, kind, bundle) => {
    expect(objectsWithin(kind, units)).toEqual(bundle);
  });

  it('bundle as every other object does under the ceiling', () => {
    expect(objectsWithin('block', 49)).toEqual(objectsOf('block', 49));
  });
});

describe('the reactors a year’s achievements fill', () => {
  const achievement = (name: string, count: number, rarity: number | null = null, contributorLevel = false) => ({
    name,
    count,
    rarity,
    contributorLevel,
  });

  it('gives every achievement its own reactor, the unranked most awarded first, then rising to the rarest', () => {
    expect(
      framesOf([
        achievement('Notable Contributor', 1, 4),
        achievement('Docs hero', 1),
        achievement('Hackathon Third Place', 1, 3),
        achievement('Fast review!', 37),
        achievement('Bug squasher', 4),
      ]),
    ).toEqual([
      { name: 'Fast review!', awards: 37, rarity: null },
      { name: 'Bug squasher', awards: 4, rarity: null },
      { name: 'Docs hero', awards: 1, rarity: null },
      { name: 'Hackathon Third Place', awards: 1, rarity: 3 },
      { name: 'Notable Contributor', awards: 1, rarity: 4 },
    ]);
  });

  it('leaves the contributor level to the contributor reactor', () => {
    expect(framesOf([achievement('Level 3 Contributor', 1, 2, true), achievement('Docs hero', 1)])).toEqual([
      { name: 'Docs hero', awards: 1, rarity: null },
    ]);
  });

  it.each([
    [20, 20],
    [21, 20],
    [30, 20],
  ])('holds %i achievements in %i reactors, keeping the most awarded', (count, shown) => {
    const frames = framesOf(Array.from({ length: count }, (_, i) => achievement(`Award ${i + 1}`, i + 1)));

    expect(frames).toHaveLength(shown);
    expect(frames[0]?.awards).toBe(count);
    expect(frames[shown - 1]?.awards).toBe(count - shown + 1);
  });

  it('never cuts the rarest for one awarded more often', () => {
    const team = Array.from({ length: 25 }, (_, i) => achievement(`Award ${i + 1}`, i + 2));
    const frames = framesOf([...team, achievement('Notable Contributor', 1, 4)]);

    expect(frames).toHaveLength(20);
    expect(frames.at(-1)).toEqual({ name: 'Notable Contributor', awards: 1, rarity: 4 });
  });

  it('holds every achievement where the cap is lifted', () => {
    const all = Array.from({ length: 30 }, (_, i) => achievement(`Award ${i + 1}`, 1));

    expect(framesOf(all, Number.POSITIVE_INFINITY)).toHaveLength(30);
  });
});
