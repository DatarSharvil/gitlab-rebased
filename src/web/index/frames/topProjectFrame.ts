import { NOT_AVAILABLE, type StoryFigures } from '../storyFigures';
import { gridLabel, plural } from './frameCopy';
import { formatFigure } from './frameFigure';

interface TopProjectFrameCopy {
  noun: string;
  visualisationLabel: string;
}

export const topProjectFrameCopy = ([
  project,
  mergeRequests,
]: StoryFigures['mostActiveProject']): TopProjectFrameCopy => {
  const noun = plural(mergeRequests, 'merge request');
  const counted = `${formatFigure(mergeRequests)} ${noun}`;

  return {
    noun,
    visualisationLabel: gridLabel(project === NOT_AVAILABLE ? counted : `${counted} in ${project}`),
  };
};
