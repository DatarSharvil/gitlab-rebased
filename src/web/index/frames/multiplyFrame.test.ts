import { describe, expect, it } from 'vitest';
import { shownCopy } from './frameCopy';
import { multiplyCopy, rolledCount } from './multiplyFrame';

const FACT = 'You began as a single cell. Now look at you: tens of trillions.';

describe('the Multiply frame copy', () => {
  it('says how far it multiplied and how long the longest one took', () => {
    expect(shownCopy(multiplyCopy({ totalMergedMRs: 212, longestOpen: { days: 214 } }, 212))).toEqual({
      headline: 'Then it multiplied.',
      body: [
        ['Into ', { text: '212', key: true }, '.'],
        ['Every one of them something you made real, even the one that took ', { text: '214', key: false }, ' days.'],
      ],
      fact: FACT,
      caption: [['shipped', '212 MRs']],
    });
  });

  it('rolls the count while the caption keeps the total', () => {
    const copy = shownCopy(multiplyCopy({ totalMergedMRs: 1_362, longestOpen: { days: 1 } }, 35));
    expect(copy.body).toEqual([
      ['Into ', { text: '35', key: true }, '.'],
      ['Every one of them something you made real, even the one that took ', { text: '1', key: false }, ' day.'],
    ]);
    expect(copy.caption).toEqual([['shipped', '1,362 MRs']]);
  });

  it('leaves the longest-open clause out when the run could not tell how long one took', () => {
    expect(shownCopy(multiplyCopy({ totalMergedMRs: 21, longestOpen: null }, 21)).body).toEqual([
      ['Into ', { text: '21', key: true }, '.'],
      ['Every one of them something you made real.'],
    ]);
  });

  it('does not claim a single merge request multiplied', () => {
    expect(shownCopy(multiplyCopy({ totalMergedMRs: 1, longestOpen: { days: 1.1 } }, 1))).toEqual({
      headline: 'Then it became real.',
      body: [
        [
          { text: '1', key: true },
          ' merge request, something you made real in ',
          { text: '1.1', key: false },
          ' days.',
        ],
      ],
      fact: FACT,
      caption: [['shipped', '1 MR']],
    });
  });

  it('keeps the single cell for a year with nothing merged', () => {
    expect(shownCopy(multiplyCopy({ totalMergedMRs: 0, longestOpen: null }, 0))).toEqual({
      headline: 'Still a single cell.',
      body: [['Nothing merged this year, yet.']],
      fact: FACT,
      caption: [['shipped', '0 MRs']],
    });
  });

  it('rolls with the stage, which is already splitting as the copy arrives, up to the total', () => {
    expect(rolledCount(0, 212)).toBeLessThan(5);
    expect(rolledCount(0.3, 212)).toBeGreaterThan(1);
    expect(rolledCount(0.3, 212)).toBeLessThan(212);
    expect(rolledCount(1, 212)).toBe(212);
    expect(rolledCount(1, 0)).toBe(0);
  });
});
