import type { PublishedData } from '~/cli/published_data';
import { archetype } from './archetype';
import { blankPageCopy } from './frames/blankPageFrame';
import { blankPageStage } from './frames/blankPageStage';
import { coverStage } from './frames/coverStage';
import { finaleStage } from './frames/finaleStage';
import type { FrameCopyText } from './frames/frameCopy';
import { liftedFrameCopy } from './frames/liftedFrame';
import { liftedStage } from './frames/liftedStage';
import { multiplyCopy, rolledCount } from './frames/multiplyFrame';
import { multiplyStage } from './frames/multiplyStage';
import { personalBestsFrameCopy } from './frames/personalBestsFrame';
import { personalBestsStage } from './frames/personalBestsStage';
import { reachFrameCopy } from './frames/reachFrame';
import { reachStage } from './frames/reachStage';
import { rhythmCopy } from './frames/rhythmFrame';
import { rhythmStage } from './frames/rhythmStage';
import { togetherStage } from './frames/togetherStage';
import type { YourCardSources } from './frames/yourCardFrame';
import { yourCardStage } from './frames/yourCardStage';
import { yourMarkCopy } from './frames/yourMarkFrame';
import { yourMarkStage } from './frames/yourMarkStage';
import { type FrameStage, type StageCells, stageCells } from './stage';
import type { StoryFigures } from './storyFigures';

interface FrameBase {
  id: string;
  label: string;
  stage: FrameStage;
  length?: number;
  flows?: boolean;
}

export type StoryFrame = FrameBase &
  (
    | { kind: 'copy'; copy: (progress: number) => FrameCopyText }
    | { kind: 'cover'; props: { username: string; gitlabYear: string } }
    | { kind: 'together'; props: Pick<StoryFigures, 'uniqueCollaborators' | 'topCollaborators'> }
    | { kind: 'finale' }
    | {
        kind: 'your-card';
        props: { username: string; avatarUrl: string | null; gitlabYear: string; figures: YourCardSources };
      }
  );

export interface StoryContext {
  reader: Pick<PublishedData['user_info'], 'username' | 'avatarUrl' | 'joinedAt'>;
  gitlabYear: string;
}

const COVER_LENGTH = 0.6;

export const FINALE_LENGTH = 0.45;

interface ContentFrame<K extends keyof StoryFigures> {
  id: string;
  label: string;
  reads: readonly K[];
  copy: (figures: Pick<StoryFigures, K>, progress: number) => FrameCopyText;
  stage: (cells: StageCells, figures: Pick<StoryFigures, K>) => FrameStage;
}

type FrameBuilder = (figures: StoryFigures, cells: StageCells) => StoryFrame;

const content =
  <K extends keyof StoryFigures>({ id, label, reads, copy, stage }: ContentFrame<K>): FrameBuilder =>
  (figures, cells) => {
    const read = Object.fromEntries(reads.map((key) => [key, figures[key]])) as Pick<StoryFigures, K>;
    return { id, label, kind: 'copy', copy: (progress) => copy(read, progress), stage: stage(cells, read) };
  };

const together: FrameBuilder = ({ uniqueCollaborators, topCollaborators }, cells) => ({
  id: 'together',
  label: 'Together',
  kind: 'together',
  props: { uniqueCollaborators, topCollaborators },
  stage: togetherStage(cells, topCollaborators),
});

const CONTENT_FRAMES: FrameBuilder[] = [
  content({
    id: 'blank-page',
    label: 'Blank page',
    reads: ['firstMergedOn'],
    copy: ({ firstMergedOn }) => blankPageCopy(firstMergedOn),
    stage: blankPageStage,
  }),
  content({
    id: 'multiply',
    label: 'Multiply',
    reads: ['totalMergedMRs', 'longestOpen', 'monthlyMerges'],
    copy: (figures, progress) => multiplyCopy(figures, rolledCount(progress, figures.totalMergedMRs)),
    stage: multiplyStage,
  }),
  content({
    id: 'reach',
    label: 'Reach',
    reads: ['projectMerges'],
    copy: ({ projectMerges }) => reachFrameCopy(projectMerges),
    stage: (cells, { projectMerges }) => reachStage(cells, projectMerges),
  }),
  content({
    id: 'rhythm',
    label: 'Rhythm',
    reads: ['monthlyMerges', 'mergesPerWeek', 'longestStreak'],
    copy: rhythmCopy,
    stage: (cells, { monthlyMerges }) => rhythmStage(cells, monthlyMerges),
  }),
  content({
    id: 'lifted',
    label: 'Lifted',
    reads: ['totalReviewedMRs', 'movedSomeoneForward'],
    copy: ({ totalReviewedMRs, movedSomeoneForward }) => liftedFrameCopy(totalReviewedMRs, movedSomeoneForward),
    stage: (cells, { totalReviewedMRs, movedSomeoneForward }) =>
      liftedStage(cells, totalReviewedMRs, movedSomeoneForward),
  }),
  together,
  content({
    id: 'personal-bests',
    label: 'Personal bests',
    reads: [
      'fastestMergeHours',
      'medianMergeHours',
      'longestStreak',
      'medianStreakDays',
      'longestOpen',
      'medianOpenDays',
    ],
    copy: personalBestsFrameCopy,
    stage: personalBestsStage,
  }),
  content({
    id: 'your-mark',
    label: 'Your mark',
    reads: [
      'totalAuthoredMRs',
      'totalReviewedMRs',
      'totalLinesAdded',
      'totalLinesDeleted',
      'totalMergedMRs',
      'monthlyMerges',
      'monthlyReviews',
    ],
    copy: (figures) => yourMarkCopy({ archetype: archetype(figures), cells: stageCells(figures.totalMergedMRs).count }),
    stage: yourMarkStage,
  }),
];

export const storyFrames = (figures: StoryFigures, context: StoryContext): StoryFrame[] => {
  const { reader, gitlabYear } = context;
  const cells = stageCells(figures.totalMergedMRs);

  const content = CONTENT_FRAMES.map((frame) => frame(figures, cells));
  const finale = finaleStage(content.at(-1)?.stage);

  return [
    {
      id: 'cover',
      label: 'Cover',
      kind: 'cover',
      props: { username: reader.username, gitlabYear },
      length: COVER_LENGTH,
      stage: coverStage(cells),
    },
    ...content,
    { id: 'finale', label: 'Finale', kind: 'finale', length: FINALE_LENGTH, stage: finale },
    {
      id: 'your-card',
      label: 'Your card',
      kind: 'your-card',
      props: { username: reader.username, avatarUrl: reader.avatarUrl, gitlabYear, figures },
      flows: true,
      stage: yourCardStage(finale),
    },
  ];
};
