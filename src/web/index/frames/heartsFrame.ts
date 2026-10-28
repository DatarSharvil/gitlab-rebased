import type { StoryFigures } from '../storyFigures';
import { type FrameCopyText, type Phrase, plural } from './frameCopy';

type Hearts = Pick<StoryFigures, 'uniqueCollaborators' | 'totalReviewedMRs'>;

export const heartsCopy = ({ uniqueCollaborators: people, totalReviewedMRs: reviews }: Hearts): FrameCopyText => {
  if (people <= 0 && reviews <= 0) {
    return {
      headline: ['Your road is open for ', { figure: 'company', key: true }, '.'],
      body: [['The first review you give lights up a heart.']],
    };
  }
  const headline: Phrase[] =
    people >= 2
      ? ['You helped ', { figure: people, key: true }, ' teammates keep going.']
      : people === 1
        ? ['You helped a ', { figure: 'teammate', key: true }, ' keep going.']
        : ['Your reviews kept work ', { figure: 'moving', key: true }, '.'];
  return {
    headline,
    body: [
      reviews > 0
        ? [{ figure: reviews }, ` ${plural(reviews, 'review')}, each one a heart.`]
        : ['Every comment you leave is a heart.'],
    ],
  };
};
