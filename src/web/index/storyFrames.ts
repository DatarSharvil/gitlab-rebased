import type { PublishedData } from '~/cli/published_data';
import { builderTypeCopy } from './frames/builderTypeFrame';
import { builderTypeStage } from './frames/builderTypeStage';
import { buildWithGitLabCopy } from './frames/buildWithGitLabFrame';
import { buildWithGitLabStage } from './frames/buildWithGitLabStage';
import { campCopy } from './frames/campFrame';
import { campStage } from './frames/campStage';
import { climbCopy } from './frames/climbFrame';
import { climbStage } from './frames/climbStage';
import { coverStage } from './frames/coverStage';
import type { FrameCopyText } from './frames/frameCopy';
import { heartsCopy } from './frames/heartsFrame';
import { heartsStage } from './frames/heartsStage';
import { meadowCopy, rhythmOf } from './frames/meadowFrame';
import { meadowStage } from './frames/meadowStage';
import { rangeCopy } from './frames/rangeFrame';
import { rangeStage } from './frames/rangeStage';
import { roadCopy } from './frames/roadFrame';
import { roadStage } from './frames/roadStage';
import { startCopy } from './frames/startFrame';
import { startStage } from './frames/startStage';
import { trailCopy } from './frames/trailFrame';
import { trailStage } from './frames/trailStage';
import type { YourCardSources } from './frames/yourCardFrame';
import { yourCardStage } from './frames/yourCardStage';
import type { FrameStage } from './stage';
import type { StoryFigures } from './storyFigures';

interface FrameBase {
  id: string;
  label: string;
  stage: FrameStage;
  part?: number;
  length?: number;
  flows?: boolean;
}

export type StoryFrame = FrameBase &
  (
    | { kind: 'copy'; copy: FrameCopyText }
    | { kind: 'cover'; props: { username: string; gitlabYear: string } }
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

export const PARTS = 8;

interface ContentFrame<K extends keyof StoryFigures> {
  id: string;
  label: string;
  reads: readonly K[];
  copy: (figures: Pick<StoryFigures, K>) => FrameCopyText;
  stage: (figures: Pick<StoryFigures, K>) => FrameStage;
}

type FrameBuilder = (figures: StoryFigures) => Omit<StoryFrame & { kind: 'copy' }, 'part'>;

const content =
  <K extends keyof StoryFigures>({ id, label, reads, copy, stage }: ContentFrame<K>): FrameBuilder =>
  (figures) => {
    const read = Object.fromEntries(reads.map((key) => [key, figures[key]])) as Pick<StoryFigures, K>;
    return { id, label, kind: 'copy', copy: copy(read), stage: stage(read) };
  };

const ARCHETYPE_READS = ['totalAuthoredMRs', 'totalReviewedMRs', 'totalLinesAdded', 'totalLinesDeleted'] as const;

const CONTENT_FRAMES: FrameBuilder[] = [
  content({
    id: 'start',
    label: 'The start',
    reads: ['firstMergedOn', 'firstMergedTitle'],
    copy: ({ firstMergedOn }) => startCopy(firstMergedOn),
    stage: startStage,
  }),
  content({ id: 'road', label: 'The road', reads: ['totalMergedMRs'], copy: roadCopy, stage: roadStage }),
  content({
    id: 'trail',
    label: 'The trail',
    reads: ['contributions', 'activeDays', 'daysSoFar', 'dailyContributions', 'longestStreak'],
    copy: trailCopy,
    stage: trailStage,
  }),
  content({
    id: 'meadow',
    label: 'The meadow',
    reads: ['contributions', 'dayParts'],
    copy: (figures) => meadowCopy(rhythmOf(figures)),
    stage: (figures) => meadowStage(rhythmOf(figures)),
  }),
  content({
    id: 'camp',
    label: 'The camp',
    reads: ['projectMerges', 'totalMergedMRs'],
    copy: campCopy,
    stage: campStage,
  }),
  content({ id: 'range', label: 'The range', reads: ['projectMerges'], copy: rangeCopy, stage: rangeStage }),
  content({ id: 'climb', label: 'The climb', reads: ['monthlyMerges'], copy: climbCopy, stage: climbStage }),
  content({
    id: 'hearts',
    label: 'The hearts',
    reads: ['uniqueCollaborators', 'totalReviewedMRs', 'topCollaborators'],
    copy: heartsCopy,
    stage: heartsStage,
  }),
  content({
    id: 'build-with-gitlab',
    label: 'Build with GitLab',
    reads: [],
    copy: buildWithGitLabCopy,
    stage: buildWithGitLabStage,
  }),
  content({
    id: 'builder-type',
    label: 'Your builder type',
    reads: ARCHETYPE_READS,
    copy: builderTypeCopy,
    stage: builderTypeStage,
  }),
];

export const eyebrowOf = ({ label, part }: Pick<StoryFrame, 'label' | 'part'>): string =>
  part === undefined
    ? label.toUpperCase()
    : `${label.toUpperCase()}  ${String(part).padStart(2, '0')} / ${String(PARTS).padStart(2, '0')}`;

export const storyFrames = (figures: StoryFigures, context: StoryContext): StoryFrame[] => {
  const { reader, gitlabYear } = context;
  const content = CONTENT_FRAMES.map((frame, index) => ({
    ...frame(figures),
    ...(index < PARTS ? { part: index + 1 } : {}),
  }));

  return [
    {
      id: 'cover',
      label: 'Cover',
      kind: 'cover',
      props: { username: reader.username, gitlabYear },
      length: COVER_LENGTH,
      stage: coverStage(),
    },
    ...content,
    {
      id: 'main-road',
      label: 'The main road',
      kind: 'your-card',
      props: { username: reader.username, avatarUrl: reader.avatarUrl, gitlabYear, figures },
      flows: true,
      stage: yourCardStage(),
    },
  ];
};
