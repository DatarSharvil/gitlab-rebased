import { type ArchetypeFigures, archetype } from '../archetype';
import type { FrameStage } from '../stage';
import { emblemMarks } from './emblemMarks';

export const questionStage = (figures: ArchetypeFigures): FrameStage => {
  const key = archetype(figures)?.key ?? 'builder';
  return {
    label: 'An emblem building itself from the bottom up',
    side: 'right',
    marks: ({ action }) => emblemMarks(key, { built: action }),
  };
};
