import { ROAD_LEVEL } from '../road';
import type { FrameStage } from '../stage';
import type { StoryFigures } from '../storyFigures';
import { MONTHS, peakOf } from './climbFrame';

export const climbStage = ({ monthlyMerges }: Pick<StoryFigures, 'monthlyMerges'>): FrameStage => {
  const peak = peakOf(monthlyMerges);
  return {
    label: peak
      ? `Twelve mountains, one per month, the tallest ${MONTHS[peak.month]} with the sun rising behind it`
      : 'Twelve low hills, one per month',
    side: 'left',
    road: ROAD_LEVEL,
    backdrop: 'stars',
  };
};
