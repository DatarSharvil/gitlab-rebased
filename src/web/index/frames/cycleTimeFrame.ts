import type { FrameBlocks } from '../blockLayer';
import { gridLabel, plural } from './frameCopy';
import { formatFigure } from './frameFigure';

const basisOf = (totalMergedMRs: number): string => {
  if (totalMergedMRs === 0) return 'No merged MRs to average yet';
  return `Based on ${formatFigure(totalMergedMRs)} merged ${plural(totalMergedMRs, 'MR')}`;
};

export const cycleTimeFrameCopy = (averageMRCycleTime: number, totalMergedMRs: number) => {
  return {
    unit: plural(averageMRCycleTime, 'hour'),
    basis: basisOf(totalMergedMRs),
  };
};

export const cycleTimeBlocks = ({ averageMRCycleTime }: { averageMRCycleTime: number }): FrameBlocks => ({
  value: averageMRCycleTime,
  label: gridLabel(`${formatFigure(averageMRCycleTime)} ${plural(averageMRCycleTime, 'hour')} from opening to merging`),
});
