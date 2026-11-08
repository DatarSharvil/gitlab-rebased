import { type Archetype, type ArchetypeKey, archetype } from './archetype';
import type { FrameCopyText, Phrase } from './frames/frameCopy';
import {
  beaconsCopy,
  bigClimbCopy,
  boardwalkCopy,
  bootCopy,
  busiestPartOf,
  campCopy,
  canalCopy,
  complexCopy,
  dayOfYear,
  duoBayCopy,
  firstCommitCopy,
  firstLightCopy,
  glowWaterCopy,
  type LevelCopy,
  stiltVillageCopy,
  totalExchanges,
  yourClassCopy,
} from './levelCopy';
import type { StoryFigures } from './storyFigures';
import type { StoryContext } from './storyFrames';

export type LevelId =
  | 'boot'
  | 'first-commit'
  | 'boardwalk'
  | 'glow-water'
  | 'duo-bay'
  | 'first-light'
  | 'camp'
  | 'beacons'
  | 'big-climb'
  | 'stilt-village'
  | 'complex'
  | 'canal'
  | 'your-class';

interface LevelBase {
  name: string;
  code: string;
  objective: string;
  hud: { number: number; total: number };
  copy: LevelCopy;
}

export type StoryLevel = LevelBase &
  ({ id: Exclude<LevelId, 'your-class'> } | { id: 'your-class'; archetype: Archetype | null });

interface Run {
  context: StoryContext;
  total: number;
}

interface LevelSpec<K extends keyof StoryFigures> {
  id: Exclude<LevelId, 'your-class'>;
  name: string;
  objective: string;
  reads: readonly K[];
  shown?: (figures: Pick<StoryFigures, K>) => boolean;
  code: (figures: Pick<StoryFigures, K>) => string;
  copy: (figures: Pick<StoryFigures, K>, run: Run) => LevelCopy;
}

interface LevelBuilder {
  shown: (figures: StoryFigures) => boolean;
  build: (figures: StoryFigures, run: Run) => Omit<StoryLevel, 'hud'>;
}

const read = <K extends keyof StoryFigures>(figures: StoryFigures, reads: readonly K[]): Pick<StoryFigures, K> =>
  Object.fromEntries(reads.map((key) => [key, figures[key]])) as Pick<StoryFigures, K>;

const level = <K extends keyof StoryFigures>(spec: LevelSpec<K>): LevelBuilder => ({
  shown: (figures) => spec.shown?.(read(figures, spec.reads)) ?? true,
  build: (figures, run) => {
    const own = read(figures, spec.reads);
    return { id: spec.id, name: spec.name, objective: spec.objective, code: spec.code(own), copy: spec.copy(own, run) };
  },
});

const padded = (count: number, width = 3): string => String(count).padStart(width, '0');

const CLASS_CODES: Record<ArchetypeKey, string> = {
  guardian: 'GRD',
  mentor: 'MNT',
  engine: 'ENG',
  pioneer: 'PNR',
  refactorer: 'RFC',
  artisan: 'ART',
};

const ARCHETYPE_READS = [
  'totalAuthoredMRs',
  'totalReviewedMRs',
  'totalLinesAdded',
  'totalLinesDeleted',
  'totalMergedMRs',
] as const;

const yourClass: LevelBuilder = {
  shown: () => true,
  build: (figures) => {
    const own = read(figures, ARCHETYPE_READS);
    const type = archetype(own);
    return {
      id: 'your-class',
      name: 'Your class',
      objective: 'Receive your reading',
      code: `CLS/${type ? CLASS_CODES[type.key] : 'BLD'}`,
      copy: yourClassCopy(own, type),
      archetype: type,
    };
  },
};

const LEVELS: LevelBuilder[] = [
  level({
    id: 'boot',
    name: 'Boot',
    objective: 'Boot the runner',
    reads: [],
    code: () => 'SYS/BOOT',
    copy: (_, { context, total }) => bootCopy(context.reader.username, context.gitlabYear, total),
  }),
  level({
    id: 'first-commit',
    name: 'First commit',
    objective: 'Trace the first signal',
    reads: ['firstMergedOn', 'firstMergedTitle', 'totalMergedMRs'],
    shown: ({ firstMergedOn, totalMergedMRs }) => firstMergedOn !== null && totalMergedMRs > 0,
    code: ({ firstMergedOn }) => `EVT/DAY-${padded(firstMergedOn ? dayOfYear(firstMergedOn) : 0)}`,
    copy: ({ firstMergedOn, firstMergedTitle }) => firstCommitCopy(firstMergedOn ?? '', firstMergedTitle),
  }),
  level({
    id: 'boardwalk',
    name: 'Boardwalk',
    objective: 'Lay the boardwalk',
    reads: ['totalMergedMRs'],
    shown: ({ totalMergedMRs }) => totalMergedMRs > 0,
    code: ({ totalMergedMRs }) => `MR/${padded(totalMergedMRs)}`,
    copy: ({ totalMergedMRs }) => boardwalkCopy(totalMergedMRs),
  }),
  level({
    id: 'glow-water',
    name: 'Glow water',
    objective: 'Light the glow water',
    reads: ['contributions', 'activeDays', 'longestStreak'],
    shown: ({ contributions, activeDays }) => contributions > 0 && activeDays > 0,
    code: ({ contributions }) => `CTB/${padded(contributions)}`,
    copy: glowWaterCopy,
  }),
  level({
    id: 'duo-bay',
    name: 'Duo bay',
    objective: 'Watch Duo work',
    reads: ['duoReviewedMRs'],
    shown: ({ duoReviewedMRs }) => duoReviewedMRs >= 1,
    code: ({ duoReviewedMRs }) => `DUO/${padded(duoReviewedMRs)}`,
    copy: ({ duoReviewedMRs }) => duoBayCopy(duoReviewedMRs),
  }),
  level({
    id: 'first-light',
    name: 'First light',
    objective: 'Read the clock',
    reads: ['dayParts'],
    shown: ({ dayParts }) => busiestPartOf(dayParts) !== undefined,
    code: ({ dayParts }) => {
      const part = busiestPartOf(dayParts);
      return `CLK/${part === 'night' || part === 'morning' ? 'AM' : 'PM'}`;
    },
    copy: ({ dayParts }) => firstLightCopy(busiestPartOf(dayParts) ?? 'morning'),
  }),
  level({
    id: 'camp',
    name: 'Camp',
    objective: 'Make camp',
    reads: ['projectMerges', 'totalMergedMRs'],
    shown: ({ projectMerges, totalMergedMRs }) => (projectMerges[0]?.merged ?? 0) > 0 && totalMergedMRs > 0,
    code: ({ projectMerges }) => `BASE/${padded(projectMerges[0]?.merged ?? 0)}`,
    copy: campCopy,
  }),
  level({
    id: 'beacons',
    name: 'Beacons',
    objective: 'Light the beacons',
    reads: ['projectMerges'],
    shown: ({ projectMerges }) => projectMerges.length > 1,
    code: ({ projectMerges }) => `PRJ/${padded(projectMerges.length - 1)}`,
    copy: ({ projectMerges }) => beaconsCopy(projectMerges.slice(1)),
  }),
  level({
    id: 'big-climb',
    name: 'The big climb',
    objective: 'Find the peak month',
    reads: ['monthlyMerges'],
    shown: ({ monthlyMerges }) => monthlyMerges.some((merged) => merged > 0),
    code: ({ monthlyMerges }) => `PK/${padded(monthlyMerges.indexOf(Math.max(...monthlyMerges)) + 1, 2)}`,
    copy: ({ monthlyMerges }) => bigClimbCopy(monthlyMerges),
  }),
  level({
    id: 'stilt-village',
    name: 'Stilt village',
    objective: 'Light the village',
    reads: ['uniqueCollaborators', 'topCollaborators'],
    shown: ({ uniqueCollaborators, topCollaborators }) =>
      uniqueCollaborators > 0 && totalExchanges(topCollaborators) > 0,
    code: ({ topCollaborators }) => `RV/${padded(totalExchanges(topCollaborators))}`,
    copy: stiltVillageCopy,
  }),
  level({
    id: 'complex',
    name: 'The complex',
    objective: 'Light the network',
    reads: ['projectMerges', 'uniqueCollaborators'],
    shown: ({ projectMerges }) => projectMerges.length > 0,
    code: ({ projectMerges, uniqueCollaborators }) => `NET/${padded(projectMerges.length + uniqueCollaborators)}`,
    copy: complexCopy,
  }),
  level({
    id: 'canal',
    name: 'The canal',
    objective: 'Follow the canal',
    reads: ['monthlyMerges', 'contributions', 'totalMergedMRs'],
    shown: ({ monthlyMerges }) => monthlyMerges.some((merged) => merged > 0),
    code: () => 'MAIN/HEAD',
    copy: canalCopy,
  }),
  yourClass,
];

const shownClause = (clause: readonly Phrase[]): boolean =>
  clause.every((phrase) => typeof phrase === 'string' || phrase.figure !== undefined);

const withheldDropped = ({ headline, body }: FrameCopyText): FrameCopyText => ({
  headline: shownClause(headline) ? headline : [],
  body: body.filter(shownClause),
});

const levelCopyShown = ({ arrival, payoff, tally, ...rest }: LevelCopy): LevelCopy => ({
  ...rest,
  arrival: withheldDropped(arrival),
  ...(payoff && { payoff: withheldDropped(payoff) }),
  ...(tally && { tally: tally.filter(shownClause) }),
});

export const storyLevels = (figures: StoryFigures, context: StoryContext): StoryLevel[] => {
  const shown = LEVELS.filter((builder) => builder.shown(figures));
  const total = shown.length;
  return shown.map((builder, index) => {
    const built = builder.build(figures, { context, total });
    return { ...built, copy: levelCopyShown(built.copy), hud: { number: index + 1, total } } as StoryLevel;
  });
};
