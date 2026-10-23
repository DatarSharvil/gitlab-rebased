import { describe, expect, it } from 'vitest';
import { copyPresence, entered, foilPlays, shownProgress } from './frameProgress';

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

describe('how present a frame copy is', () => {
  it('fades in as the frame pins and is fully in by progress 0.15', () => {
    expect(copyPresence(0, false)).toBe(0);
    expect(copyPresence(0.075, false)).toBeCloseTo(0.5);
    expect(copyPresence(0.15, false)).toBe(1);
  });

  it('holds while the frame is read, then fades out over the last tenth', () => {
    expect(copyPresence(0.5, false)).toBe(1);
    expect(copyPresence(0.9, false)).toBe(1);
    expect(copyPresence(0.95, false)).toBeCloseTo(0.5);
    expect(copyPresence(1, false)).toBe(0);
  });

  it('is fully in under reduced motion, wherever the scroll is', () => {
    expect(copyPresence(0, true)).toBe(1);
    expect(copyPresence(1, true)).toBe(1);
  });
});

describe('the foil shimmer', () => {
  it('starts once the copy is more than three quarters in', () => {
    expect(foilPlays(false, 0.7)).toBe(false);
    expect(foilPlays(false, 0.8)).toBe(true);
  });

  it('keeps playing as the copy fades, stopping only once it is almost gone', () => {
    expect(foilPlays(true, 0.3)).toBe(true);
    expect(foilPlays(true, 0.04)).toBe(false);
  });
});
