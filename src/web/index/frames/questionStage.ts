import { type ArchetypeFigures, archetype } from '../archetype';
import type { FrameStage } from '../stage';
import { emblemMarks } from './emblemMarks';

export const questionStage = (figures: ArchetypeFigures): FrameStage => {
  const type = archetype(figures);
  if (!type) return { label: '', side: 'right' };
  return {
    label: 'An emblem building itself from the bottom up',
    side: 'right',
    marks: ({ action }) => emblemMarks(type.key, { built: action }),
  };
};
