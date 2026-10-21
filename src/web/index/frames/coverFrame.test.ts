import { describe, expect, it } from 'vitest';
import { scrollCueOpacity } from './coverFrame';

describe('the cover scroll cue', () => {
  it('shows when the story opens', () => {
    expect(scrollCueOpacity(0, false)).toBe(1);
  });

  it('fades out once the reader has started scrolling, gone by progress 0.3', () => {
    expect(scrollCueOpacity(0.15, false)).toBeCloseTo(0.5);
    expect(scrollCueOpacity(0.3, false)).toBe(0);
  });

  it('stays visible under reduced motion, where every frame is held at progress 1', () => {
    expect(scrollCueOpacity(1, true)).toBe(1);
  });
});
