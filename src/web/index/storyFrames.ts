import type { z } from 'zod';
import type { userInfoSchema } from '~/cli/user_info/user_schema';
import type { RunCapabilities } from '~/shared/capabilities';
import { blankPageStage } from './frames/blankPageStage';
import { coverStage } from './frames/coverStage';
import { finaleStage } from './frames/finaleStage';
import { liftedStage } from './frames/liftedStage';
import { multiplyStage } from './frames/multiplyStage';
import { personalBestsStage } from './frames/personalBestsStage';
import { reachStage } from './frames/reachStage';
import { rhythmStage } from './frames/rhythmStage';
import { togetherStage } from './frames/togetherStage';
import { yourCardStage } from './frames/yourCardStage';
import { yourMarkStage } from './frames/yourMarkStage';
import { type FrameStage, type StageCells, stageCells } from './stage';
import type { StoryFigures } from './storyFigures';

export type FrameComponent =
  | 'CoverFrame'
  | 'BlankPageFrame'
  | 'MultiplyFrame'
  | 'ReachFrame'
  | 'RhythmFrame'
  | 'LiftedFrame'
  | 'TogetherFrame'
  | 'PersonalBestsFrame'
  | 'YourMarkFrame'
  | 'FinaleFrame'
  | 'YourCardFrame';

export interface StoryFrame {
  id: string;
  label: string;
  component: FrameComponent;
  props: Record<string, unknown>;
  length?: number;
  stage?: FrameStage;
  flows?: boolean;
}

export interface StoryContext {
  userInfo: z.infer<typeof userInfoSchema>;
  capabilities: RunCapabilities;
  gitlabYear: string;
}

const COVER_LENGTH = 0.6;

const FINALE_LENGTH = 0.45;

type FrameSources = StoryFigures & Pick<StoryContext, 'capabilities' | 'gitlabYear'>;

const content =
  <K extends keyof FrameSources>(
    id: string,
    label: string,
    component: FrameComponent,
    keys: readonly K[],
    stage: (cells: StageCells, sources: FrameSources) => FrameStage,
  ) =>
  (sources: FrameSources, cells: StageCells): StoryFrame => {
    const props = Object.fromEntries(keys.map((key) => [key, sources[key]])) as Pick<FrameSources, K>;
    return { id, label, component, props, stage: stage(cells, sources) };
  };

const CONTENT_FRAMES = [
  content('blank-page', 'Blank page', 'BlankPageFrame', ['firstMergedOn'], blankPageStage),
  content('multiply', 'Multiply', 'MultiplyFrame', ['totalMergedMRs', 'longestOpen'], multiplyStage),
  content('reach', 'Reach', 'ReachFrame', ['projectMerges'], (cells, { projectMerges }) =>
    reachStage(cells, projectMerges),
  ),
  content(
    'rhythm',
    'Rhythm',
    'RhythmFrame',
    ['monthlyMerges', 'mergesPerWeek', 'longestStreak'],
    (cells, { monthlyMerges }) => rhythmStage(cells, monthlyMerges),
  ),
  content('lifted', 'Lifted', 'LiftedFrame', ['totalReviewedMRs'], (cells, { totalReviewedMRs }) =>
    liftedStage(cells, totalReviewedMRs),
  ),
  content(
    'together',
    'Together',
    'TogetherFrame',
    ['uniqueCollaborators', 'topCollaborators'],
    (cells, { topCollaborators }) => togetherStage(cells, topCollaborators),
  ),
  content(
    'personal-bests',
    'Personal bests',
    'PersonalBestsFrame',
    ['fastestMergeHours', 'medianMergeHours', 'longestStreak', 'medianStreakDays', 'longestOpen', 'medianOpenDays'],
    personalBestsStage,
  ),
  content(
    'your-mark',
    'Your mark',
    'YourMarkFrame',
    ['totalAuthoredMRs', 'totalReviewedMRs', 'totalLinesAdded', 'totalLinesDeleted', 'totalMergedMRs', 'capabilities'],
    yourMarkStage,
  ),
];

export const storyFrames = (figures: StoryFigures, context: StoryContext): StoryFrame[] => {
  const { userInfo, capabilities, gitlabYear } = context;
  const sources = { ...figures, capabilities, gitlabYear };
  const cells = stageCells(figures.totalMergedMRs);

  const content = CONTENT_FRAMES.map((frame) => frame(sources, cells));
  const finale = finaleStage(content.at(-1)?.stage);

  return [
    {
      id: 'cover',
      label: 'Cover',
      component: 'CoverFrame',
      props: { username: userInfo.username, gitlabYear },
      length: COVER_LENGTH,
      stage: coverStage(cells),
    },
    ...content,
    {
      id: 'finale',
      label: 'Finale',
      component: 'FinaleFrame',
      props: {},
      length: FINALE_LENGTH,
      stage: finale,
    },
    {
      id: 'your-card',
      label: 'Your card',
      component: 'YourCardFrame',
      props: {
        username: userInfo.username,
        avatarUrl: userInfo.avatarUrl,
        gitlabYear,
        figures: sources,
      },
      flows: true,
      stage: yourCardStage(finale),
    },
  ];
};
