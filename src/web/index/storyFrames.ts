import type { PublishedData } from '~/cli/published_data';
import { bridgeCopy } from './frames/bridgeFrame';
import { bridgeStage } from './frames/bridgeStage';
import { builderTypeCopy } from './frames/builderTypeFrame';
import { builderTypeStage } from './frames/builderTypeStage';
import { buildWithGitLabCopy } from './frames/buildWithGitLabFrame';
import { buildWithGitLabStage } from './frames/buildWithGitLabStage';
import { campCopy } from './frames/campFrame';
import { campStage } from './frames/campStage';
import { climbCopy } from './frames/climbFrame';
import { climbStage } from './frames/climbStage';
import { coverStage } from './frames/coverStage';
import { crewCopy } from './frames/crewFrame';
import { crewStage } from './frames/crewStage';
import type { FrameCopyText } from './frames/frameCopy';
import { gardenCopy } from './frames/gardenFrame';
import { gardenStage } from './frames/gardenStage';
import { heartsCopy } from './frames/heartsFrame';
import { heartsStage } from './frames/heartsStage';
import { meadowCopy, rhythmOf } from './frames/meadowFrame';
import { meadowStage } from './frames/meadowStage';
import { mineCopy } from './frames/mineFrame';
import { mineStage } from './frames/mineStage';
import { questionCopy } from './frames/questionFrame';
import { questionStage } from './frames/questionStage';
import { startCopy } from './frames/startFrame';
import { startStage } from './frames/startStage';
import type { YourCardSources } from './frames/yourCardFrame';
import { yourCardStage } from './frames/yourCardStage';
import type { FrameStage, StageSide } from './stage';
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
    | { kind: 'copy'; copy: FrameCopyText }
    | { kind: 'cover'; props: { username: string; gitlabYear: string } }
    | {
        kind: 'your-card';
        props: { username: string; gitlabYear: string; figures: YourCardSources; base?: string };
      }
  );

export interface StoryContext {
  reader: Pick<PublishedData['user_info'], 'username' | 'joinedAt'>;
  gitlabYear: string;
  base?: string;
}

const COVER_LENGTH = 0.6;

const CLIMB_LENGTH = 1.6;

export const PARTS = 8;

interface ContentFrame<K extends keyof StoryFigures> {
  id: string;
  label: string;
  part?: number;
  length?: number;
  reads: readonly K[];
  shown?: (figures: Pick<StoryFigures, K>) => boolean;
  copy: (figures: Pick<StoryFigures, K>) => FrameCopyText;
  stage: (figures: Pick<StoryFigures, K>) => FrameStage;
}

type FrameBuilder = (figures: StoryFigures) => (StoryFrame & { kind: 'copy' }) | undefined;

const content =
  <K extends keyof StoryFigures>({
    id,
    label,
    part,
    length,
    reads,
    shown,
    copy,
    stage,
  }: ContentFrame<K>): FrameBuilder =>
  (figures) => {
    const read = Object.fromEntries(reads.map((key) => [key, figures[key]])) as Pick<StoryFigures, K>;
    if (shown && !shown(read)) return undefined;
    const built = stage(read);
    return {
      id,
      label,
      kind: 'copy',
      copy: copy(read),
      stage: part === undefined ? built : { ...built, part },
      ...(length === undefined ? {} : { length }),
    };
  };

const alternating = (frames: readonly (StoryFrame & { kind: 'copy' })[]): (StoryFrame & { kind: 'copy' })[] => {
  let rooms = 0;
  return frames.map((frame) => {
    if (frame.stage.road === undefined) return frame;
    const side: StageSide = rooms++ % 2 ? 'left' : 'right';
    return { ...frame, stage: { ...frame.stage, side } };
  });
};

const ARCHETYPE_READS = ['totalAuthoredMRs', 'totalReviewedMRs', 'totalLinesAdded', 'totalLinesDeleted'] as const;

const CONTENT_FRAMES: FrameBuilder[] = [
  content({
    id: 'start',
    label: 'The start',
    part: 1,
    reads: ['firstMergedOn', 'firstMergedTitle'],
    copy: ({ firstMergedOn }) => startCopy(firstMergedOn),
    stage: startStage,
  }),
  content({
    id: 'bridge',
    label: 'The bridge',
    part: 2,
    reads: ['totalMergedMRs'],
    copy: bridgeCopy,
    stage: bridgeStage,
  }),
  content({
    id: 'mine',
    label: 'The mine',
    part: 3,
    reads: ['contributions', 'activeDays', 'dailyContributions', 'longestStreak'],
    copy: mineCopy,
    stage: mineStage,
  }),
  content({
    id: 'meadow',
    label: 'The meadow',
    part: 4,
    reads: ['contributions', 'dayParts'],
    copy: (figures) => meadowCopy(rhythmOf(figures)),
    stage: (figures) => meadowStage(rhythmOf(figures)),
  }),
  content({
    id: 'camp',
    label: 'The camp',
    part: 5,
    reads: ['projectMerges', 'totalMergedMRs'],
    copy: campCopy,
    stage: campStage,
  }),
  content({
    id: 'garden',
    label: 'The garden',
    part: 6,
    reads: ['projectMerges'],
    copy: gardenCopy,
    stage: gardenStage,
  }),
  content({
    id: 'climb',
    label: 'The climb',
    part: 7,
    length: CLIMB_LENGTH,
    reads: ['monthlyMerges'],
    copy: climbCopy,
    stage: climbStage,
  }),
  content({
    id: 'crew',
    label: 'The crew',
    reads: ['duoReviewedMRs'],
    shown: ({ duoReviewedMRs }) => duoReviewedMRs >= 1,
    copy: crewCopy,
    stage: crewStage,
  }),
  content({
    id: 'hearts',
    label: 'The hearts',
    part: 8,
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
  content({ id: 'question', label: 'The question', reads: ARCHETYPE_READS, copy: questionCopy, stage: questionStage }),
  content({
    id: 'builder-type',
    label: 'Your builder type',
    reads: ARCHETYPE_READS,
    copy: builderTypeCopy,
    stage: builderTypeStage,
  }),
];

export const eyebrowOf = ({ label, stage: { part } }: Pick<StoryFrame, 'label' | 'stage'>): string =>
  part === undefined
    ? label.toUpperCase()
    : `${label.toUpperCase()}  ${String(part).padStart(2, '0')} / ${String(PARTS).padStart(2, '0')}`;

export const storyFrames = (figures: StoryFigures, context: StoryContext): StoryFrame[] => {
  const { reader, gitlabYear } = context;
  const content = alternating(CONTENT_FRAMES.map((build) => build(figures)).filter((frame) => frame !== undefined));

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
      props: { username: reader.username, gitlabYear, figures, base: context.base },
      flows: true,
      stage: yourCardStage(),
    },
  ];
};
