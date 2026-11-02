import type { StoryFigures } from '../storyFigures';
import type { FrameCopyText } from './frameCopy';

export const crewCopy = ({ duoReviewedMRs }: Pick<StoryFigures, 'duoReviewedMRs'>): FrameCopyText => ({
  headline: ['You didn’t climb ', { figure: 'alone', key: true }, '.'],
  body: [['Duo reviewed ', { figure: duoReviewedMRs }, ' of your merge requests.']],
});
