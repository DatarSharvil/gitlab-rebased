import { type ArchetypeFigures, archetype } from '../archetype';
import type { FrameStage } from '../stage';
import { emblemMarks } from './emblemMarks';

export const builderTypeStage = (figures: ArchetypeFigures): FrameStage => {
  const type = archetype(figures);
  if (!type) {
    return {
      label: 'A builder’s emblem, the GitLab tanuki',
      side: 'right',
      marks: () => emblemMarks('builder', { built: 1 }),
    };
  }
  return {
    label: `${type.title}’s emblem`,
    side: 'right',
    marks: ({ arrive, time }) => emblemMarks(type.key, { built: 1, swept: arrive, time }),
  };
};
