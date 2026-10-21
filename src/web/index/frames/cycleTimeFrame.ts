import { counted, plural } from './frameCopy';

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
