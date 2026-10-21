import type { StoryFigures } from '../storyFigures';
import { formatFigure } from './frameProgress';

interface TopProjectFrameCopy {
  noun: string;
  ariaLabel: string;
}

// What `storyFigures()` names the project when no public project led the year.
const NO_PROJECT = 'N/A';

export const topProjectFrameCopy = ([
  project,
  mergeRequests,
]: StoryFigures['mostActiveProject']): TopProjectFrameCopy => {
  const noun = mergeRequests === 1 ? 'merge request' : 'merge requests';
  const counted = `${formatFigure(mergeRequests)} ${noun}`;

  return {
    noun,
    ariaLabel: `A grid lit in proportion to ${project === NO_PROJECT ? counted : `${counted} in ${project}`}`,
  };
};
