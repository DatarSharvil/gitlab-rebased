import { NOT_AVAILABLE, type StoryFigures } from '../storyFigures';
import { formatFigure } from './frameFigure';

interface TopProjectFrameCopy {
  noun: string;
  ariaLabel: string;
}

export const topProjectFrameCopy = ([
  project,
  mergeRequests,
]: StoryFigures['mostActiveProject']): TopProjectFrameCopy => {
  const noun = mergeRequests === 1 ? 'merge request' : 'merge requests';
  const counted = `${formatFigure(mergeRequests)} ${noun}`;

  return {
    noun,
    ariaLabel: `A grid lit in proportion to ${project === NOT_AVAILABLE ? counted : `${counted} in ${project}`}`,
  };
};
