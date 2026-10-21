import type { z } from 'zod';
import type { userInfoSchema } from '~/cli/user_info/user_schema';
import type { RunCapabilities } from '~/shared/capabilities';
import type { FrameBlocks } from './blockLayer';
import { activeDaysBlocks } from './frames/activeDaysFrame';
import { busiestMonthBlocks } from './frames/busiestMonthFrame';
import { codeReviewsBlocks } from './frames/codeReviewsFrame';
import { collaboratorsBlocks } from './frames/collaboratorsFrame';
import { cycleTimeBlocks } from './frames/cycleTimeFrame';
import { issuesEpicsBlocks } from './frames/issuesEpicsFrame';
import { languagesBlocks } from './frames/languagesFrame';
import { linesOfCodeBlocks } from './frames/linesOfCodeFrame';
import { personalityBlocks } from './frames/personalityFrame';
import { topProjectBlocks } from './frames/topProjectFrame';
import { totalMergeRequestsBlocks } from './frames/totalMergeRequestsFrame';
import type { StoryFrame } from './scrollStory';
import type { StoryFigures } from './storyFigures';

export type FrameComponent =
  | 'CoverFrame'
  | 'TotalMergeRequestsFrame'
  | 'LinesOfCodeFrame'
  | 'ActiveDaysFrame'
  | 'BusiestMonthFrame'
  | 'CollaboratorsFrame'
  | 'TopProjectFrame'
  | 'LanguagesFrame'
  | 'CodeReviewsFrame'
  | 'IssuesEpicsFrame'
  | 'CycleTimeFrame'
  | 'PersonalityFrame'
  | 'ClosingFrame';

export interface StoryContext {
  userInfo: z.infer<typeof userInfoSchema>;
  capabilities: RunCapabilities;
  gitlabYear: string;
  base: string;
}

export const COVER_LENGTH = 0.6;

const content = <P extends Record<string, unknown>>(
  id: string,
  label: string,
  component: FrameComponent,
  props: P,
  blocks: (props: P) => FrameBlocks,
): StoryFrame<FrameComponent> => ({ id, label, component, props, blocks: blocks(props) });

export const storyFrames = (figures: StoryFigures, context: StoryContext): StoryFrame<FrameComponent>[] => {
  const { userInfo, capabilities, gitlabYear, base } = context;

  return [
    {
      id: 'cover',
      label: 'Cover',
      component: 'CoverFrame',
      props: { userInfo, gitlabYear },
      length: COVER_LENGTH,
    },
    content(
      'total-mrs',
      'Merge requests',
      'TotalMergeRequestsFrame',
      {
        totalAuthoredMRs: figures.totalAuthoredMRs,
        totalReviewedMRs: figures.totalReviewedMRs,
        uniqueProjects: figures.uniqueProjects,
      },
      totalMergeRequestsBlocks,
    ),
    content(
      'lines-of-code',
      'Lines of code',
      'LinesOfCodeFrame',
      {
        totalLinesAdded: figures.totalLinesAdded,
        totalLinesDeleted: figures.totalLinesDeleted,
        capabilities,
      },
      linesOfCodeBlocks,
    ),
    content(
      'active-days',
      'Active days',
      'ActiveDaysFrame',
      { activeDays: figures.activeDays, gitlabYear },
      activeDaysBlocks,
    ),
    content(
      'busiest-month',
      'Busiest month',
      'BusiestMonthFrame',
      { busiestMonth: figures.busiestMonth },
      busiestMonthBlocks,
    ),
    content(
      'collaborators',
      'Collaborators',
      'CollaboratorsFrame',
      { uniqueCollaborators: figures.uniqueCollaborators },
      collaboratorsBlocks,
    ),
    content(
      'top-project',
      'Top project',
      'TopProjectFrame',
      { mostActiveProject: figures.mostActiveProject },
      topProjectBlocks,
    ),
    content(
      'languages',
      'Languages',
      'LanguagesFrame',
      { topLanguages: figures.topLanguages, capabilities },
      languagesBlocks,
    ),
    content(
      'code-reviews',
      'Code reviews',
      'CodeReviewsFrame',
      { totalReviewedMRs: figures.totalReviewedMRs, totalComments: figures.totalComments },
      codeReviewsBlocks,
    ),
    content(
      'issues-epics',
      'Issues and epics',
      'IssuesEpicsFrame',
      { totalIssues: figures.totalIssues, totalEpics: figures.totalEpics, capabilities },
      issuesEpicsBlocks,
    ),
    content(
      'cycle-time',
      'Cycle time',
      'CycleTimeFrame',
      { averageMRCycleTime: figures.averageMRCycleTime, totalMergedMRs: figures.totalMergedMRs },
      cycleTimeBlocks,
    ),
    content(
      'personality',
      'Code personality',
      'PersonalityFrame',
      {
        totalAuthoredMRs: figures.totalAuthoredMRs,
        totalReviewedMRs: figures.totalReviewedMRs,
        totalLinesAdded: figures.totalLinesAdded,
        totalLinesDeleted: figures.totalLinesDeleted,
        capabilities,
      },
      personalityBlocks,
    ),
    {
      id: 'closing',
      label: 'Closing',
      component: 'ClosingFrame',
      props: { userInfo, gitlabYear, base },
    },
  ];
};
