import { ROAD_LEVEL } from '../road';
import type { FrameStage } from '../stage';
import type { StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';

export const roadStage = ({ totalMergedMRs }: Pick<StoryFigures, 'totalMergedMRs'>): FrameStage => ({
  label: totalMergedMRs
    ? `Footprints along the road behind you, ${counted(totalMergedMRs, 'merged change')}`
    : 'An open road with no footprints yet',
  side: 'left',
  road: ROAD_LEVEL,
  backdrop: 'cells',
});
