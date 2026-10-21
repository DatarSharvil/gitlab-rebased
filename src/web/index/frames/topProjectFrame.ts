import { NOT_AVAILABLE, type StoryFigures } from '../storyFigures';
import { plural } from './frameCopy';

interface TopProjectFrameCopy {
  lead: string;
  project: string | null;
  noun: string;
}

export const topProjectFrameCopy = ([
  project,
  mergeRequests,
]: StoryFigures['mostActiveProject']): TopProjectFrameCopy => {
  const led = project !== NOT_AVAILABLE;

  return {
    lead: led ? 'Your #1 project was' : 'No project led your year',
    project: led ? project : null,
    noun: plural(mergeRequests, 'merge request'),
  };
};
