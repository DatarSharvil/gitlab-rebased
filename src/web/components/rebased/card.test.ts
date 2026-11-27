import { describe, expect, it } from 'vitest';
import { type CardVariant, cardClasses } from './card';

const VARIANTS: CardVariant[] = ['default', 'subtle', 'success', 'warning', 'brand'];

describe('cardClasses', () => {
  it.each(VARIANTS)('draws a %s card square, edged with a hairline, as the end screen draws a tile', (variant) => {
    const classes = cardClasses({ variant, padding: 'default' }).split(' ');
    expect(classes.filter((name) => /rounded/.test(name))).toEqual([]);
    expect(classes).toContain('border');
  });

  it('stands a card on the tile surface, and a card inside one on the tile’s raised surface', () => {
    expect(cardClasses({ variant: 'default', padding: 'default' })).toContain('bg-tile border-tile-edge');
    expect(cardClasses({ variant: 'subtle', padding: 'compact' })).toContain('bg-tile-raised border-tile-edge');
  });

  it.each(VARIANTS)('draws a %s card from the tile and the kit, with none of Pajamas’ surfaces', (variant) => {
    const classes = cardClasses({ variant, padding: 'default' }).split(' ');
    expect(classes.filter((name) => /^gl-(?:bg|border)-/.test(name))).toEqual([]);
    expect(classes.some((name) => /^bg-tile/.test(name))).toBe(true);
  });

  it.each([
    ['success', '--kit-success'],
    ['warning', '--kit-acc'],
    ['brand', '--kit-tier'],
  ] as const)('marks a %s card by its leading edge, in %s', (variant, colour) => {
    expect(cardClasses({ variant, padding: 'default' })).toContain(`border-l-(${colour})`);
  });
});
