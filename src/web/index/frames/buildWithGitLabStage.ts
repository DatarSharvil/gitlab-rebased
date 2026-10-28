import { ROAD_LEVEL } from '../road';
import type { FrameStage } from '../stage';

export const buildWithGitLabStage = (): FrameStage => ({
  label: 'A banner on two poles with a commit tree branching across it, one orange dot that is you',
  side: 'right',
  road: ROAD_LEVEL,
  backdrop: 'void',
});
