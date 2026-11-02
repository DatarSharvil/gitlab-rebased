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

interface ContentFrame<K extends keyof StoryFigures> {
  id: string;
  label: string;
  numbered?: boolean;
  length?: number;
  reads: readonly K[];
  shown?: (figures: Pick<StoryFigures, K>) => boolean;
  copy: (figures: Pick<StoryFigures, K>) => FrameCopyText;
  stage: (figures: Pick<StoryFigures, K>) => FrameStage;
}

interface FrameBuilder {
  numbered: boolean;
  build: (figures: StoryFigures, part: number | undefined) => (StoryFrame & { kind: 'copy' }) | undefined;
}

const content = <K extends keyof StoryFigures>({
  id,
  label,
  numbered = false,
  length,
  reads,
  shown,
  copy,
  stage,
}: ContentFrame<K>): FrameBuilder => ({
  numbered,
  build: (figures, part) => {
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
  },
});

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
    numbered: true,
    reads: ['firstMergedOn', 'firstMergedTitle'],
    copy: ({ firstMergedOn }) => startCopy(firstMergedOn),
    stage: startStage,
  }),
  content({
    id: 'bridge',
    label: 'The bridge',
    numbered: true,
    reads: ['totalMergedMRs'],
    copy: bridgeCopy,
    stage: bridgeStage,
  }),
  content({
    id: 'mine',
    label: 'The mine',
    numbered: true,
    reads: ['contributions', 'activeDays', 'dailyContributions', 'longestStreak'],
    copy: mineCopy,
    stage: mineStage,
  }),
  content({
    id: 'meadow',
    label: 'The meadow',
    numbered: true,
    reads: ['contributions', 'dayParts'],
    copy: (figures) => meadowCopy(rhythmOf(figures)),
    stage: (figures) => meadowStage(rhythmOf(figures)),
  }),
  content({
    id: 'camp',
    label: 'The camp',
    numbered: true,
    reads: ['projectMerges', 'totalMergedMRs'],
    copy: campCopy,
    stage: campStage,
  }),
  content({
    id: 'garden',
    label: 'The garden',
    numbered: true,
    reads: ['projectMerges'],
    copy: gardenCopy,
    stage: gardenStage,
  }),
  content({
    id: 'climb',
    label: 'The climb',
    numbered: true,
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
    numbered: true,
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

const NUMBERED = CONTENT_FRAMES.filter(({ numbered }) => numbered);

export const PARTS = NUMBERED.length;

const partOf = (builder: FrameBuilder): number | undefined => {
  const at = NUMBERED.indexOf(builder);
  return at < 0 ? undefined : at + 1;
};

export const eyebrowOf = ({ label, stage: { part } }: Pick<StoryFrame, 'label' | 'stage'>): string =>
  part === undefined
    ? label.toUpperCase()
    : `${label.toUpperCase()}  ${String(part).padStart(2, '0')} / ${String(PARTS).padStart(2, '0')}`;

export const storyFrames = (figures: StoryFigures, context: StoryContext): StoryFrame[] => {
  const { reader, gitlabYear } = context;
  const content = alternating(
    CONTENT_FRAMES.map((builder) => builder.build(figures, partOf(builder))).filter((frame) => frame !== undefined),
  );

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
