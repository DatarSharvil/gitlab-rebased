import { formatFigure } from './frameProgress';

const basisOf = (totalMergedMRs: number): string => {
  if (totalMergedMRs === 0) return 'No merged MRs to average yet';
  return `Based on ${formatFigure(totalMergedMRs)} merged ${totalMergedMRs === 1 ? 'MR' : 'MRs'}`;
};

export const cycleTimeFrameCopy = (averageMRCycleTime: number, totalMergedMRs: number) => {
  const unit = averageMRCycleTime === 1 ? 'hour' : 'hours';
  return {
    unit,
    basis: basisOf(totalMergedMRs),
    visualisationLabel: `A grid lit in proportion to ${formatFigure(averageMRCycleTime)} ${unit} from opening to merging`,
  };
};
