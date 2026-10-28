import { type ArchetypeFigures, archetype } from '../archetype';
import { ROAD_LEVEL } from '../road';
import type { FrameStage } from '../stage';

export const builderTypeStage = (figures: ArchetypeFigures): FrameStage => {
  const type = archetype(figures);
  return {
    label: type ? `${type.title}'s scene, framed, with you beside it` : 'A framed scene with you beside it',
    side: 'right',
    road: ROAD_LEVEL,
    backdrop: 'stars',
  };
};
