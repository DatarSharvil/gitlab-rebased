import { ROAD_LEVEL } from '../road';
import type { FrameStage } from '../stage';
import type { StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';

export const trailStage = ({
  activeDays,
}: Pick<
  StoryFigures,
  'contributions' | 'activeDays' | 'daysSoFar' | 'dailyContributions' | 'longestStreak'
>): FrameStage => ({
  label: `Your year's calendar above the road, ${counted(activeDays, 'day')} lit`,
  side: 'right',
  road: ROAD_LEVEL,
  backdrop: 'void',
});
