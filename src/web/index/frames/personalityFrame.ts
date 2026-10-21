import type { RunCapabilities } from '~/shared/capabilities';
import { codePersonality, type PersonalityFigures } from '../codePersonality';

type DiffStats = Pick<RunCapabilities, 'diffStats'>;

export const framePersonality = (figures: PersonalityFigures, { diffStats }: DiffStats) =>
  diffStats ? codePersonality(figures) : null;
