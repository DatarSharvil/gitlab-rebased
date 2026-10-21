import { describe, expect, it } from 'vitest';
import { entered, shownProgress } from './frameProgress';

describe('the progress a frame shows', () => {
  it('follows the scroll when motion is allowed', () => {
    expect(shownProgress(0.2, false)).toBe(0.2);
  });

  it('is the finished state under reduced motion, wherever the scroll is', () => {
    expect(shownProgress(0, true)).toBe(1);
    expect(shownProgress(0.2, true)).toBe(1);
  });

  it('stays between 0 and 1', () => {
    expect(shownProgress(-0.1, false)).toBe(0);
    expect(shownProgress(1.2, false)).toBe(1);
  });
});

describe('a frame entrance', () => {
  it('starts hidden when the frame pins', () => {
    expect(entered(0)).toBe(0);
  });

  it('is complete by progress 0.3 and holds, as the count-up does', () => {
    expect(entered(0.15)).toBeCloseTo(0.5);
    expect(entered(0.3)).toBe(1);
    expect(entered(1)).toBe(1);
  });

  it('stays within 0 and 1 when scroll overshoots', () => {
    expect(entered(-0.2)).toBe(0);
    expect(entered(1.4)).toBe(1);
  });
});
