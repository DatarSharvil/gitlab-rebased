import { describe, expect, it } from 'vitest';
import { attachesToFigure, statClasses, statGridClasses } from './stat';

describe('attachesToFigure', () => {
  it('sets a percent sign against the figure, in its size, and a worded unit apart from it', () => {
    expect(attachesToFigure('%')).toBe(true);
    expect(attachesToFigure('lines')).toBe(false);
  });
});

describe('statGridClasses', () => {
  it('stacks the stats on a phone and lays three in a row from md', () => {
    expect(statGridClasses(3)).toBe('gl-grid gl-gap-5 gl-grid-cols-1 md:gl-grid-cols-3');
  });

  it('lays four two by two on a phone and in a row from md', () => {
    expect(statGridClasses(4)).toBe('gl-grid gl-gap-5 gl-grid-cols-2 md:gl-grid-cols-4');
  });
});

describe('the hairline stats', () => {
  it('sit a hairline apart in the same columns, with no gap between them', () => {
    expect(statGridClasses(5, 'hairline')).toBe('gl-grid hairline-grid gl-grid-cols-2 md:gl-grid-cols-5');
  });

  it('draw each stat as a hairline cell, its title a mono eyebrow over the game’s figure', () => {
    const { cell, title, figure } = statClasses('hairline');

    expect(cell).toContain('hairline-cell');
    expect(title).toContain('game-eyebrow');
    expect(figure).toContain('game-figure');
  });

  it('leave a tile stat its tile label and figure', () => {
    expect(statClasses('tile').figure).toContain('tile-figure');
  });
});
