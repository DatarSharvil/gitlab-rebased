import { gridLabel, plural } from './frameCopy';
import { formatFigure } from './frameFigure';

const basisOf = (totalMergedMRs: number): string => {
  if (totalMergedMRs === 0) return 'No merged MRs to average yet';
  return `Based on ${formatFigure(totalMergedMRs)} merged ${plural(totalMergedMRs, 'MR')}`;
};

export const cycleTimeFrameCopy = (averageMRCycleTime: number, totalMergedMRs: number) => {
  const unit = plural(averageMRCycleTime, 'hour');
  return {
    unit,
    basis: basisOf(totalMergedMRs),
    visualisationLabel: gridLabel(`${formatFigure(averageMRCycleTime)} ${unit} from opening to merging`),
  };
};
