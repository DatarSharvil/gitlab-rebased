import { describe, expect, it } from 'vitest';
import { blankPageCopy } from './blankPageFrame';
import { shownCopy } from './frameCopy';

const FACT = 'The iron in your blood was made inside a star. You were always built for this.';

describe('the blank-page frame copy', () => {
  it('dates the year’s first merge as the point of light it began with', () => {
    expect(shownCopy(blankPageCopy('2026-01-14'))).toEqual({
      headline: 'Everything big starts small.',
      body: [['Yours began on ', { text: 'January 14', key: true }, ' with a single point of light.']],
      fact: FACT,
      caption: [['first_merge', 'jan 14']],
    });
  });

  it('reads the date as written, whatever the reader’s time zone', () => {
    expect(shownCopy(blankPageCopy('2026-12-31')).caption).toEqual([['first_merge', 'dec 31']]);
    expect(shownCopy(blankPageCopy('2026-03-01')).body[0]).toContainEqual({ text: 'March 1', key: true });
  });

  it('leaves out the date and its caption when no first merge was found, never inventing one', () => {
    expect(shownCopy(blankPageCopy(null))).toEqual({
      headline: 'Everything big starts small.',
      body: [['Yours began with a single point of light.']],
      fact: FACT,
      caption: [],
    });
  });
});
