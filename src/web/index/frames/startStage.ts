import { ROAD_LEVEL } from '../road';
import type { FrameStage } from '../stage';
import type { StoryFigures } from '../storyFigures';
import { longDate } from './startFrame';

export const startStage = ({
  firstMergedOn,
}: Pick<StoryFigures, 'firstMergedOn' | 'firstMergedTitle'>): FrameStage => ({
  label: firstMergedOn
    ? `A stone gate on the road with a campfire beside it: your first merge request, on ${longDate(firstMergedOn)}`
    : 'A stone gate on an empty road',
  side: 'right',
  road: ROAD_LEVEL,
  backdrop: 'forest',
});
