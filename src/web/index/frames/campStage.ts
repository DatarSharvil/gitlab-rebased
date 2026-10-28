import { ROAD_LEVEL } from '../road';
import type { FrameStage } from '../stage';
import type { StoryFigures } from '../storyFigures';
import { campName } from './campFrame';
import { counted } from './frameCopy';

export const campStage = ({ projectMerges }: Pick<StoryFigures, 'projectMerges' | 'totalMergedMRs'>): FrameStage => {
  const top = projectMerges[0];
  return {
    label: top
      ? `A tent in ${campName(top.name)}, ringed by trees for ${counted(top.merged, 'change')}`
      : 'An empty clearing, no camp pitched yet',
    side: 'right',
    road: ROAD_LEVEL,
    backdrop: 'forest',
  };
};
