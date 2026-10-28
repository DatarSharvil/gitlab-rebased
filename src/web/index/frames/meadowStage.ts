import { ROAD_LEVEL } from '../road';
import type { FrameStage } from '../stage';
import type { Rhythm } from './meadowFrame';

const AWAKE: Record<Rhythm, string> = {
  morning: 'the morning birds are awake',
  afternoon: 'the afternoon butterflies are awake',
  evening: 'the evening fireflies are awake',
  steady: 'every creature is awake',
  new: 'the creatures are only stirring',
};

export const meadowStage = (rhythm: Rhythm): FrameStage => ({
  label: `A meadow of morning, afternoon and evening; ${AWAKE[rhythm]}`,
  side: 'left',
  road: ROAD_LEVEL,
  backdrop: 'forest',
});
