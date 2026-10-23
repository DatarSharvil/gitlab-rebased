import { describe, expect, it } from 'vitest';
import { coverFrameCopy, coverPresence } from './coverFrame';
import { shownCopy } from './frameCopy';

describe('the cover’s copy', () => {
  it('names the story and its year, says what it is, and who it is for', () => {
    expect(shownCopy(coverFrameCopy('ada-l', '2026'))).toEqual({
      headline: 'Rebased 2026',
      body: [['Your year, one bright point at a time.']],
      caption: [['for', '@ada-l']],
    });
  });

  it('takes the year the run was for', () => {
    expect(coverFrameCopy('ada-l', '2025').headline).toBe('Rebased 2025');
  });

  it('leaves out who it is for when the run has no username, rather than a bare @', () => {
    expect(shownCopy(coverFrameCopy('', '2026')).caption).toEqual([]);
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
