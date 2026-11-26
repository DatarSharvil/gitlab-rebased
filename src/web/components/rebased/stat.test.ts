import { describe, expect, it } from 'vitest';
import { attachesToFigure, statGridClasses } from './stat';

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
