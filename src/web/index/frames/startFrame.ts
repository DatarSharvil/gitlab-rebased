import type { StoryFigures } from '../storyFigures';
import type { FrameCopyText } from './frameCopy';

export const longDate = (isoDate: string): string =>
  new Date(`${isoDate}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

export const startCopy = (firstMergedOn: StoryFigures['firstMergedOn']): FrameCopyText =>
  firstMergedOn
    ? {
        headline: ['Your journey began on ', { figure: longDate(firstMergedOn), key: true }, '.'],
        body: [['Your first step.']],
      }
    : {
        headline: ['Your journey starts ', { figure: 'here', key: true }, '.'],
        body: [['Your first merged change will be your first step.']],
      };
