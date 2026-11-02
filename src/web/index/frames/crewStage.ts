import { ROAD_LEVEL } from '../road';
import type { FrameStage } from '../stage';
import type { StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';

export const crewStage = ({ duoReviewedMRs }: Pick<StoryFigures, 'duoReviewedMRs'>): FrameStage => ({
  label: `A tanuki over a row of gems, ${counted(duoReviewedMRs, 'merge request')} Duo reviewed`,
  side: 'left',
  road: ROAD_LEVEL,
  ground: 'rock',
});
