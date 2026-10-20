import { describe, expect, it } from 'vitest';
import {
  attachesToFigure,
  STAT_COUNT_UP_SECONDS,
  STAT_DESCRIPTION,
  STAT_TITLE,
  STAT_UNIT,
  statFigure,
  statGridClasses,
} from './stat';

describe('STAT_TITLE', () => {
  it('is set in the body size, as GitLab’s single stat titles are, not as an uppercase eyebrow', () => {
    expect(STAT_TITLE.split(' ')).toContain('gl-text-base');
    expect(STAT_TITLE).not.toMatch(/gl-uppercase|gl-tracking-/);
  });
});

describe('STAT_UNIT', () => {
  it('sets a worded unit one step from the figure, in body text that does not compete with it', () => {
    expect(STAT_UNIT.split(' ')).toEqual(
      expect.arrayContaining(['gl-ml-2', 'gl-text-base', 'gl-font-normal', 'gl-text-subtle']),
    );
  });
});

describe('STAT_DESCRIPTION', () => {
  it('is body text under the figure, as the hand-built tiles had it', () => {
    expect(STAT_DESCRIPTION).toBe('gl-text-base gl-leading-20 gl-text-subtle');
  });
});

describe('attachesToFigure', () => {
  it('sets a percent sign against the figure, in its size, and a worded unit apart from it', () => {
    expect(attachesToFigure('%')).toBe(true);
    expect(attachesToFigure('lines')).toBe(false);
  });
});

describe('STAT_COUNT_UP_SECONDS', () => {
  it('is the two seconds GitLab’s animated number takes', () => {
    expect(STAT_COUNT_UP_SECONDS).toBe(2);
  });
});

describe('statFigure', () => {
  it('groups thousands with commas, as the count-up does', () => {
    expect(statFigure(1372, 0)).toBe('1,372');
  });

  it('shows the decimal places asked for', () => {
    expect(statFigure(188.84, 1)).toBe('188.8');
    expect(statFigure(50, 1)).toBe('50.0');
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
