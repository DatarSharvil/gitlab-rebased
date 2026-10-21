import type { FrameBlocks } from '../blockLayer';
import { counted, gridLabel, plural } from './frameCopy';

const basisOf = (totalMergedMRs: number): string => {
  if (totalMergedMRs === 0) return 'No merged MRs to average yet';
  return `Based on ${counted(totalMergedMRs, 'merged MR')}`;
};

export const cycleTimeFrameCopy = (averageMRCycleTime: number, totalMergedMRs: number) => {
  return {
    unit: plural(averageMRCycleTime, 'hour'),
    basis: basisOf(totalMergedMRs),
  };
};

export const cycleTimeBlocks = ({ averageMRCycleTime }: { averageMRCycleTime: number }): FrameBlocks => ({
  value: averageMRCycleTime,
  label: gridLabel(`${counted(averageMRCycleTime, 'hour')} from opening to merging`),
});
