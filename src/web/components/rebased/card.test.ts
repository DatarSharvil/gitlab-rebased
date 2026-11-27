import { describe, expect, it } from 'vitest';
import { type CardVariant, cardClasses, cardHeading } from './card';

const VARIANTS: CardVariant[] = ['default', 'success', 'warning', 'brand'];

describe('cardClasses', () => {
  it.each(VARIANTS)('draws a %s card square, edged with a hairline, as the end screen draws a tile', (variant) => {
    const classes = cardClasses({ variant, padding: 'default' }).split(' ');
    expect(classes.filter((name) => /rounded/.test(name))).toEqual([]);
    expect(classes).toContain('border');
  });

  it('stands a card on the tile surface, a card inside another one too', () => {
    expect(cardClasses({ variant: 'default', padding: 'default' })).toContain('bg-tile border-tile-edge');
    expect(cardClasses({ variant: 'default', padding: 'compact' })).toContain('bg-tile border-tile-edge');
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

describe('the unboxed card', () => {
  it('keeps only a hairline across its top, with no tile surface, side edges or padding round it', () => {
    expect(cardClasses({ variant: 'unboxed', padding: 'default' })).toBe('border-t border-tile-edge gl-pt-5');
  });

  it('titles itself in the game’s type, its description a mono lede', () => {
    expect(cardHeading('unboxed')).toEqual({
      title: expect.stringContaining('game-title'),
      description: expect.stringContaining('game-lede'),
    });
  });

  it('leaves every boxed card’s title a tile label', () => {
    expect(cardHeading('default').title).toContain('tile-label');
  });
});
