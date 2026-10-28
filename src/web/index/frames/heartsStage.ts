import { ROAD_LEVEL } from '../road';
import type { FrameStage } from '../stage';
import type { StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';

export const heartsStage = ({
  uniqueCollaborators,
}: Pick<StoryFigures, 'uniqueCollaborators' | 'topCollaborators'>): FrameStage => ({
  label: uniqueCollaborators
    ? `${counted(uniqueCollaborators, 'teammate')}, each with a heart above their head`
    : 'An empty road, waiting for company',
  side: 'right',
  road: ROAD_LEVEL,
  backdrop: 'cells',
});
