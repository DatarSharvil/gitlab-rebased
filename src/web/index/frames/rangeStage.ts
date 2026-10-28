import { ROAD_LEVEL } from '../road';
import type { FrameStage } from '../stage';
import type { StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';

export const rangeStage = ({ projectMerges }: Pick<StoryFigures, 'projectMerges'>): FrameStage => ({
  label: projectMerges.length
    ? `A star map of ${counted(projectMerges.length, 'project')}`
    : 'A night sky with no stars yet',
  side: 'right',
  road: ROAD_LEVEL,
  backdrop: 'stars',
});
