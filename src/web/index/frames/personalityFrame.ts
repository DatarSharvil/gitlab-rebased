import type { RunCapabilities } from '~/shared/capabilities';
import type { FrameBlocks } from '../blockLayer';
import { codePersonality, type PersonalityFigures } from '../codePersonality';
import { gridLabel, plural, withheldGridLabel } from './frameCopy';
import { formatFigure } from './frameFigure';

type DiffStats = Pick<RunCapabilities, 'diffStats'>;

export const framePersonality = (figures: PersonalityFigures, { diffStats }: DiffStats) =>
  diffStats ? codePersonality(figures) : null;

export const personalityBlocks = ({
  totalAuthoredMRs,
  totalReviewedMRs,
  capabilities,
}: Pick<PersonalityFigures, 'totalAuthoredMRs' | 'totalReviewedMRs'> & { capabilities: DiffStats }): FrameBlocks => {
  if (!capabilities.diffStats) return { value: 0, label: withheldGridLabel('diffStats') };
  const value = totalAuthoredMRs + totalReviewedMRs;
  return { value, label: gridLabel(`${formatFigure(value)} ${plural(value, 'merge request')} authored or reviewed`) };
};
