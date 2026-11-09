import type { LevelCopyText } from '../phrases';
import type { StoryFigures } from '../storyFigures';

export const crewCopy = ({ duoReviewedMRs }: Pick<StoryFigures, 'duoReviewedMRs'>): LevelCopyText => ({
  headline: ['You didn’t climb ', { figure: 'alone', key: true }, '.'],
  body: [['Duo reviewed ', { figure: duoReviewedMRs }, ' of your merge requests.']],
});
