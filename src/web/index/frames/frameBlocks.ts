import { CAPABILITY_LABELS, type RunCapabilities } from '~/shared/capabilities';
import { languageName } from '../../figures/languages';
import type { FrameBlocks } from '../BlockLayer/blockLayer';
import { NOT_AVAILABLE, type StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';

type DiffStats = { capabilities: Pick<RunCapabilities, 'diffStats'> };

const lit = (value: number, illustrated: string): FrameBlocks => ({
  value,
  label: `A grid lit in proportion to ${illustrated}`,
});

const WITHHELD_DIFF_STATS: FrameBlocks = {
  value: 0,
  label: `An unlit grid: this report does not include ${CAPABILITY_LABELS.diffStats}`,
};

export const totalMergeRequestsBlocks = ({ totalAuthoredMRs }: Pick<StoryFigures, 'totalAuthoredMRs'>) =>
  lit(totalAuthoredMRs, `${counted(totalAuthoredMRs, 'merge request')} shipped`);

export const linesOfCodeBlocks = ({
  totalLinesAdded,
  capabilities,
}: Pick<StoryFigures, 'totalLinesAdded'> & DiffStats) =>
  capabilities.diffStats ? lit(totalLinesAdded, `${counted(totalLinesAdded, 'line')} added`) : WITHHELD_DIFF_STATS;

export const activeDaysBlocks = ({ activeDays }: Pick<StoryFigures, 'activeDays'>) =>
  lit(activeDays, counted(activeDays, 'active day'));

export const busiestMonthBlocks = ({ busiestMonth: { month, count } }: Pick<StoryFigures, 'busiestMonth'>) => {
  const shipped = `${counted(count, 'merge request')} shipped`;
  return lit(count, month === NOT_AVAILABLE ? shipped : `${shipped} in ${month}`);
};

export const collaboratorsBlocks = ({ uniqueCollaborators }: Pick<StoryFigures, 'uniqueCollaborators'>) =>
  lit(uniqueCollaborators, `${counted(uniqueCollaborators, 'developer')} you collaborated with`);

export const topProjectBlocks = ({ mostActiveProject: [project, count] }: Pick<StoryFigures, 'mostActiveProject'>) => {
  const mergeRequests = counted(count, 'merge request');
  return lit(count, project === NOT_AVAILABLE ? mergeRequests : `${mergeRequests} in ${project}`);
};

export const languagesBlocks = ({
  topLanguages: [leader],
  capabilities,
}: Pick<StoryFigures, 'topLanguages'> & DiffStats) => {
  if (!capabilities.diffStats) return WITHHELD_DIFF_STATS;
  if (!leader) return lit(0, '0 files changed');
  const [extension, files] = leader;
  return lit(files, counted(files, `${languageName(extension)} file`));
};

export const codeReviewsBlocks = ({ totalReviewedMRs }: Pick<StoryFigures, 'totalReviewedMRs'>) =>
  lit(totalReviewedMRs, `${counted(totalReviewedMRs, 'merge request')} reviewed`);

export const issuesEpicsBlocks = ({ totalIssues }: Pick<StoryFigures, 'totalIssues'>) =>
  lit(totalIssues, counted(totalIssues, 'issue'));

export const cycleTimeBlocks = ({ averageMRCycleTime }: Pick<StoryFigures, 'averageMRCycleTime'>) =>
  lit(averageMRCycleTime, `${counted(averageMRCycleTime, 'hour')} from opening to merging`);

export const personalityBlocks = ({
  totalAuthoredMRs,
  totalReviewedMRs,
  capabilities,
}: Pick<StoryFigures, 'totalAuthoredMRs' | 'totalReviewedMRs'> & DiffStats) => {
  if (!capabilities.diffStats) return WITHHELD_DIFF_STATS;
  const value = totalAuthoredMRs + totalReviewedMRs;
  return lit(value, `${counted(value, 'merge request')} authored or reviewed`);
};
