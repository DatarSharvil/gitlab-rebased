import { describe, expect, it } from 'vitest';
import { coverFrameCopy, coverPresence } from './coverFrame';
import { shownCopy } from './frameCopy';

describe('the cover’s copy', () => {
  it('names Rebased, sets its year quietly beneath, and greets the reader by handle', () => {
    expect(shownCopy(coverFrameCopy('ada-l', '2026'))).toEqual({
      headline: ['Rebased ', { text: '2026', key: false, dim: true }],
      body: [[{ text: '@ada-l', key: false, dim: false }, ', let’s see where you went this year.']],
    });
  });

  it('takes the year the run was for', () => {
    expect(shownCopy(coverFrameCopy('ada-l', '2025')).headline).toContainEqual({ text: '2025', key: false, dim: true });
  });

  it('greets no one by name when the run has no username, rather than a bare @', () => {
    expect(shownCopy(coverFrameCopy('', '2026')).body).toEqual([['Let’s see where you went this year.']]);
  });
});

describe('the cover’s presence', () => {
  it('is there from the first screen, the cover having nothing to fade in from', () => {
    expect(coverPresence(0, false)).toBe(1);
    expect(coverPresence(0.6, false)).toBe(1);
  });

  it('fades out as the reader scrolls on into the story, gone by the end of the cover', () => {
    expect(coverPresence(0.8, false)).toBeCloseTo(0.5);
    expect(coverPresence(1, false)).toBe(0);
  });

  it('stays whole under reduced motion', () => {
    expect(coverPresence(1, true)).toBe(1);
  });
});
