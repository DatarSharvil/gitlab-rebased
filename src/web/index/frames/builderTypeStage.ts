import { type ArchetypeFigures, archetype } from '../archetype';
import type { FrameStage } from '../stage';
import { emblemMarks } from './emblemMarks';

export const builderTypeStage = (figures: ArchetypeFigures): FrameStage => {
  const type = archetype(figures);
  if (!type) return { label: '', side: 'right' };
  return {
    label: `${type.title}’s emblem`,
    side: 'right',
    marks: ({ arrive, time }) => emblemMarks(type.key, { built: 1, swept: arrive, time }),
  };
};
