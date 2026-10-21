import type { FrameBlocks } from '../blockLayer';
import { NOT_AVAILABLE, type StoryFigures } from '../storyFigures';
import { gridLabel, plural } from './frameCopy';
import { formatFigure } from './frameFigure';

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

export const topProjectBlocks = ({
  mostActiveProject: [project, mergeRequests],
}: Pick<StoryFigures, 'mostActiveProject'>): FrameBlocks => {
  const counted = `${formatFigure(mergeRequests)} ${plural(mergeRequests, 'merge request')}`;
  return { value: mergeRequests, label: gridLabel(project === NOT_AVAILABLE ? counted : `${counted} in ${project}`) };
};
