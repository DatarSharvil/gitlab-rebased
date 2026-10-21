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

export interface StoryFrame {
  id: string;
  label: string;
  component: FrameComponent;
  props: Record<string, unknown>;
  length?: number;
  blocks?: FrameBlocks;
}

export interface StoryContext {
  userInfo: z.infer<typeof userInfoSchema>;
  capabilities: RunCapabilities;
  gitlabYear: string;
  base: string;
}

const COVER_LENGTH = 0.6;

type FrameSources = StoryFigures & Pick<StoryContext, 'capabilities' | 'gitlabYear'>;

const pick = <K extends keyof FrameSources>(sources: FrameSources, keys: readonly K[]): Pick<FrameSources, K> =>
  Object.fromEntries(keys.map((key) => [key, sources[key]])) as Pick<FrameSources, K>;

const content =
  <K extends keyof FrameSources>(
    id: string,
    label: string,
    component: FrameComponent,
    keys: readonly K[],
    blocks: (props: Pick<FrameSources, K>) => FrameBlocks,
  ) =>
  (sources: FrameSources): StoryFrame => {
    const props = pick(sources, keys);
    return { id, label, component, props, blocks: blocks(props) };
  };

const CONTENT_FRAMES = [
  content(
    'total-mrs',
    'Merge requests',
    'TotalMergeRequestsFrame',
    ['totalAuthoredMRs', 'totalReviewedMRs', 'uniqueProjects'],
    totalMergeRequestsBlocks,
  ),
  content(
    'lines-of-code',
    'Lines of code',
    'LinesOfCodeFrame',
    ['totalLinesAdded', 'totalLinesDeleted', 'capabilities'],
    linesOfCodeBlocks,
  ),
  content('active-days', 'Active days', 'ActiveDaysFrame', ['activeDays', 'gitlabYear'], activeDaysBlocks),
  content('busiest-month', 'Busiest month', 'BusiestMonthFrame', ['busiestMonth'], busiestMonthBlocks),
  content('collaborators', 'Collaborators', 'CollaboratorsFrame', ['uniqueCollaborators'], collaboratorsBlocks),
  content('top-project', 'Top project', 'TopProjectFrame', ['mostActiveProject'], topProjectBlocks),
  content('languages', 'Languages', 'LanguagesFrame', ['topLanguages', 'capabilities'], languagesBlocks),
  content('code-reviews', 'Code reviews', 'CodeReviewsFrame', ['totalReviewedMRs', 'totalComments'], codeReviewsBlocks),
  content(
    'issues-epics',
    'Issues and epics',
    'IssuesEpicsFrame',
    ['totalIssues', 'totalEpics', 'capabilities'],
    issuesEpicsBlocks,
  ),
  content('cycle-time', 'Cycle time', 'CycleTimeFrame', ['averageMRCycleTime', 'totalMergedMRs'], cycleTimeBlocks),
  content(
    'personality',
    'Code personality',
    'PersonalityFrame',
    ['totalAuthoredMRs', 'totalReviewedMRs', 'totalLinesAdded', 'totalLinesDeleted', 'capabilities'],
    personalityBlocks,
  ),
];

export const storyFrames = (figures: StoryFigures, context: StoryContext): StoryFrame[] => {
  const { userInfo, capabilities, gitlabYear, base } = context;
  const sources = { ...figures, capabilities, gitlabYear };

  return [
    {
      id: 'cover',
      label: 'Cover',
      component: 'CoverFrame',
      props: { userInfo, gitlabYear },
      length: COVER_LENGTH,
    },
    ...CONTENT_FRAMES.map((frame) => frame(sources)),
    {
      id: 'closing',
      label: 'Closing',
      component: 'ClosingFrame',
      props: { userInfo, gitlabYear, base },
    },
  ];
};
