import { describe, expect, it } from 'vitest';
import { shownCopy } from './frameCopy';
import { liftedFrameCopy } from './liftedFrame';

const HEADLINE = 'Most of what holds things together can’t be seen.';
const FACT = 'In a galaxy, most of the mass is matter we can’t see. We know it’s there by what it holds together.';

describe('the Lifted frame copy', () => {
  it('counts the reader’s reviews as quiet work with a big effect', () => {
    expect(shownCopy(liftedFrameCopy(187))).toEqual({
      headline: HEADLINE,
      body: [[{ text: '187', key: true }, ' reviews. Quiet work, big effect.']],
      fact: FACT,
      caption: [['reviews', '187']],
    });
  });

  it('says review, not reviews, for one, and groups the thousands', () => {
    expect(shownCopy(liftedFrameCopy(1)).body).toEqual([
      [{ text: '1', key: true }, ' review. Quiet work, big effect.'],
    ]);
    expect(shownCopy(liftedFrameCopy(1_203)).caption).toEqual([['reviews', '1,203']]);
  });

  it('does not claim a big effect for a year with no reviews', () => {
    expect(shownCopy(liftedFrameCopy(0))).toEqual({
      headline: HEADLINE,
      body: [['No reviews this year.']],
      fact: FACT,
      caption: [['reviews', '0']],
    });
  });

  it('leaves the reviews clause and caption out when the run could not count them', () => {
    expect(shownCopy(liftedFrameCopy(undefined))).toEqual({ headline: HEADLINE, body: [], fact: FACT, caption: [] });
  });
});
