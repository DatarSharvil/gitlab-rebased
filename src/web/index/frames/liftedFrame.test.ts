import { describe, expect, it } from 'vitest';
import { shownCopy } from './frameCopy';
import { liftedFrameCopy } from './liftedFrame';

const HEADLINE = 'Most of what holds things together can’t be seen.';
const FACT = 'In a galaxy, most of the mass is matter we can’t see. We know it’s there by what it holds together.';

describe('the Lifted frame copy', () => {
  it('counts the reader’s reviews as quiet work with a big effect, and the times one moved someone forward', () => {
    expect(shownCopy(liftedFrameCopy(187, 41))).toEqual({
      headline: HEADLINE,
      body: [
        [{ text: '187', key: true }, ' reviews.'],
        [{ text: '41', key: false }, ' times, someone moved forward because you looked.'],
        ['Quiet work, big effect.'],
      ],
      fact: FACT,
      caption: [
        ['reviews', '187'],
        ['moved_someone_forward', '41'],
      ],
    });
  });

  it('says review and time, not reviews and times, for one, and groups the thousands', () => {
    expect(shownCopy(liftedFrameCopy(1, 1)).body).toEqual([
      [{ text: '1', key: true }, ' review.'],
      [{ text: '1', key: false }, ' time, someone moved forward because you looked.'],
      ['Quiet work, big effect.'],
    ]);
    expect(shownCopy(liftedFrameCopy(1_203, 1_002)).caption).toEqual([
      ['reviews', '1,203'],
      ['moved_someone_forward', '1,002'],
    ]);
  });

  it('leaves the moved-forward clause and caption out when the run could not count them', () => {
    expect(shownCopy(liftedFrameCopy(187, null))).toEqual({
      headline: HEADLINE,
      body: [[{ text: '187', key: true }, ' reviews.'], ['Quiet work, big effect.']],
      fact: FACT,
      caption: [['reviews', '187']],
    });
  });

  it('does not claim anyone moved forward when nobody did, but says so in the caption', () => {
    const { body, caption } = shownCopy(liftedFrameCopy(187, 0));

    expect(body).toEqual([[{ text: '187', key: true }, ' reviews.'], ['Quiet work, big effect.']]);
    expect(caption).toEqual([
      ['reviews', '187'],
      ['moved_someone_forward', '0'],
    ]);
  });

  it('does not claim a big effect for a year with no reviews', () => {
    expect(shownCopy(liftedFrameCopy(0, 0))).toEqual({
      headline: HEADLINE,
      body: [['No reviews this year.']],
      fact: FACT,
      caption: [
        ['reviews', '0'],
        ['moved_someone_forward', '0'],
      ],
    });
  });
});
