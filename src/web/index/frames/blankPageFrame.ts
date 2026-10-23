import type { StoryFigures } from '../storyFigures';
import type { FrameCopyText } from './frameCopy';

const dayOf = (isoDate: string, month: 'long' | 'short'): string =>
  new Date(`${isoDate}T00:00:00Z`).toLocaleDateString('en-US', { month, day: 'numeric', timeZone: 'UTC' });

export const blankPageCopy = (firstMergedOn: StoryFigures['firstMergedOn']): FrameCopyText => ({
  headline: 'Everything big starts small.',
  body: [
    firstMergedOn
      ? ['Yours began on ', { figure: dayOf(firstMergedOn, 'long'), key: true }, ' with a single point of light.']
      : ['Yours began with a single point of light.'],
  ],
  fact: 'The iron in your blood was made inside a star. You were always built for this.',
  caption: [['first_merge', firstMergedOn ? dayOf(firstMergedOn, 'short').toLowerCase() : undefined]],
});
