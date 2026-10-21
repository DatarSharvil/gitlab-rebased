import { NOT_AVAILABLE, type StoryFigures } from '../storyFigures';
import { gridLabel, plural } from './frameCopy';
import { formatFigure } from './frameFigure';

interface TopProjectFrameCopy {
  lead: string;
  project: string | null;
  noun: string;
  visualisationLabel: string;
}

export const topProjectFrameCopy = ([
  project,
  mergeRequests,
]: StoryFigures['mostActiveProject']): TopProjectFrameCopy => {
  const led = project !== NOT_AVAILABLE;
  const noun = plural(mergeRequests, 'merge request');
  const counted = `${formatFigure(mergeRequests)} ${noun}`;

  return {
    lead: led ? 'Your #1 project was' : 'No project led your year',
    project: led ? project : null,
    noun,
    visualisationLabel: gridLabel(led ? `${counted} in ${project}` : counted),
  };
};
