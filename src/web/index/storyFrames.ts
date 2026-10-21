import type { z } from 'zod';
import type { userInfoSchema } from '~/cli/user_info/user_schema';
import type { RunCapabilities } from '~/shared/capabilities';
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

export interface ListedFrame {
  id: string;
  label: string;
  component: FrameComponent;
  props: Record<string, unknown>;
  length?: number;
}

export const COVER_LENGTH = 0.6;

export const storyFrames = (figures: StoryFigures, context: StoryContext): ListedFrame[] => {
  const { userInfo, capabilities, gitlabYear, base } = context;

  return [
    {
      id: 'cover',
      label: 'Cover',
      component: 'CoverFrame',
      props: { userInfo, gitlabYear },
      length: COVER_LENGTH,
    },
    {
      id: 'total-mrs',
      label: 'Merge requests',
      component: 'TotalMergeRequestsFrame',
      props: {
        totalAuthoredMRs: figures.totalAuthoredMRs,
        totalReviewedMRs: figures.totalReviewedMRs,
        uniqueProjects: figures.uniqueProjects,
      },
    },
    {
      id: 'lines-of-code',
      label: 'Lines of code',
      component: 'LinesOfCodeFrame',
      props: {
        totalLinesAdded: figures.totalLinesAdded,
        totalLinesDeleted: figures.totalLinesDeleted,
        capabilities,
      },
    },
    {
      id: 'active-days',
      label: 'Active days',
      component: 'ActiveDaysFrame',
      props: { activeDays: figures.activeDays, activeDaysPercent: figures.activeDaysPercent },
    },
    {
      id: 'busiest-month',
      label: 'Busiest month',
      component: 'BusiestMonthFrame',
      props: { busiestMonth: figures.busiestMonth },
    },
    {
      id: 'collaborators',
      label: 'Collaborators',
      component: 'CollaboratorsFrame',
      props: { uniqueCollaborators: figures.uniqueCollaborators },
    },
    {
      id: 'top-project',
      label: 'Top project',
      component: 'TopProjectFrame',
      props: { mostActiveProject: figures.mostActiveProject },
    },
    {
      id: 'languages',
      label: 'Languages',
      component: 'LanguagesFrame',
      props: { topLanguages: figures.topLanguages, capabilities },
    },
    {
      id: 'code-reviews',
      label: 'Code reviews',
      component: 'CodeReviewsFrame',
      props: { totalReviewedMRs: figures.totalReviewedMRs, totalComments: figures.totalComments },
    },
    {
      id: 'issues-epics',
      label: 'Issues and epics',
      component: 'IssuesEpicsFrame',
      props: { totalIssues: figures.totalIssues, totalEpics: figures.totalEpics, capabilities },
    },
    {
      id: 'cycle-time',
      label: 'Cycle time',
      component: 'CycleTimeFrame',
      props: { averageMRCycleTime: figures.averageMRCycleTime, totalMergedMRs: figures.totalMergedMRs },
    },
    {
      id: 'personality',
      label: 'Code personality',
      component: 'PersonalityFrame',
      props: {
        totalAuthoredMRs: figures.totalAuthoredMRs,
        totalReviewedMRs: figures.totalReviewedMRs,
        totalLinesAdded: figures.totalLinesAdded,
        totalLinesDeleted: figures.totalLinesDeleted,
      },
    },
    {
      id: 'closing',
      label: 'Closing',
      component: 'ClosingFrame',
      props: { userInfo, gitlabYear, base },
    },
  ];
};
