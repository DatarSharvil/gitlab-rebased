import type { PublishedData } from '~/cli/published_files';
import { MONTH_ABBREVIATIONS } from '../components/months';
import { dayPartOf } from '../figures/activity';
import {
  ARCHETYPE_READS,
  type Archetype,
  type ArchetypeFigures,
  type ArchetypeKey,
  collaborationTermsOf,
} from './archetype';
import {
  achievementsCopy,
  BUSIEST_SPAN,
  beaconsCopy,
  bigClimbCopy,
  boardwalkCopy,
  bootCopy,
  busiestSpanOf,
  CHANGES,
  CONTRIBUTIONS,
  campCopy,
  canalCopy,
  collaborationComplexCopy,
  commentsCopy,
  complexCopy,
  dayOfYear,
  dayOneCopy,
  duoBayCopy,
  firstCommitCopy,
  firstContributionCopy,
  firstLightCopy,
  firstLightVisitorArrival,
  flowCopy,
  glowWaterCopy,
  type LevelCopy,
  type Noun,
  nounOf,
  privateClassCopy,
  STREAK_NAMED,
  sampleBootCopy,
  stiltVillageCopy,
  studioCopy,
  type Tallied,
  type TallyNouns,
  totalExchanges,
  yourClassCopy,
} from './levelCopy';
import {
  type Beacon,
  type Bundle,
  beaconsOf,
  framesOf,
  type LevelObjects,
  objectsOf,
  objectsWithin,
  teammatesOf,
} from './levelObjects';
import { inWords, type LevelCopyText, type Phrase, plural } from './phrases';
import type { PrivateYearFacts } from './privateYear';
import type { PlayedRoute, Route } from './runPlan';
import { SAMPLE_NAMES } from './sampleYears';
import type { StoryFigures } from './storyFigures';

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
  | 'achievements'
  | 'studio'
  | 'your-class';

interface LevelBase {
  name: string;
  code?: string;
  objective: string;
  about: string;
  hud: { number: number; total: number; sample?: string };
  copy: LevelCopy;
  visitorCopy?: LevelCopy;
  objects?: LevelObjects;
  hours?: Hours;
  stone?: string;
  months?: readonly number[];
  sign?: string;
  signHref?: string;
  place?: LevelPlace;
  closest?: Closest;
  noun?: Noun;
}

export interface Closest {
  username: string;
  exchanges: number;
}

export interface Hours {
  from: number;
  to: number;
}

export interface GlowBud {
  day: number;
  units: number;
  streak: boolean;
}

export const CANAL_BRANCHES = 5;

export interface LevelPlace {
  glow?: { buds: GlowBud[]; streak?: string };
  network?: { towers: number; people: number; named?: Beacon[] };
  canal?: { branches: number[]; toasts: { each: Noun; done: string } };
  workshop?: { tier: number | null; held: number | null };
}

export interface StoryContext {
  reader: Pick<PublishedData['user_info'], 'username' | 'joinedAt'>;
  gitlabYear: string;
  base?: string;
  instanceUrl?: string;
  sample?: PlayedRoute;
}

export const pageOn = (instanceUrl: string | undefined, path: string | null | undefined): string | undefined =>
  instanceUrl && path ? `${instanceUrl}/${path}` : undefined;

const projectPage = (
  { instanceUrl }: StoryContext,
  project: { name: string | null; path: string | null } | undefined,
): string | undefined => (project?.name ? pageOn(instanceUrl, project.path) : undefined);

const mergedIn = (
  context: StoryContext,
  project: { name: string | null; path: string | null } | undefined,
): string | undefined => {
  const page = projectPage(context, project);
  const year = Number(context.gitlabYear);
  // GitLab 18.6 added merged_after and merged_before to the merge request list; older versions ignore them.
  const query = new URLSearchParams({
    state: 'merged',
    author_username: context.reader.username,
    merged_after: `${year}-01-01`,
    merged_before: `${year + 1}-01-01`,
  });
  return page && `${page}/-/merge_requests?${query}`;
};

export type StoryLevel = LevelBase &
  (
    | { id: Exclude<LevelId, 'your-class'> }
    | { id: 'your-class'; archetype: Archetype; tallies?: readonly [Tallied, Tallied] }
  );

interface RunInfo {
  context: StoryContext;
  archetype: Archetype;
  route: Route;
  total: number;
}

interface LevelSpec<K extends keyof StoryFigures> {
  id: Exclude<LevelId, 'your-class'>;
  name: string;
  objective: string;
  about: string;
  reads: readonly K[];
  shown?: (figures: Pick<StoryFigures, K>) => boolean;
  code?: (figures: Pick<StoryFigures, K>) => string;
  copy: (figures: Pick<StoryFigures, K>, run: RunInfo) => LevelCopy;
  visitorCopy?: (figures: Pick<StoryFigures, K>, copy: LevelCopy) => LevelCopy;
  objects?: (figures: Pick<StoryFigures, K>, run: RunInfo) => Counted;
  hours?: (figures: Pick<StoryFigures, K>) => Hours;
  stone?: (figures: Pick<StoryFigures, K>) => string;
  months?: (figures: Pick<StoryFigures, K>) => readonly number[];
  sign?: (figures: Pick<StoryFigures, K>) => string;
  signHref?: (figures: Pick<StoryFigures, K>, run: RunInfo) => string | undefined;
  place?: (figures: Pick<StoryFigures, K>, objects: LevelObjects | undefined, run: RunInfo) => LevelPlace;
  closest?: (figures: Pick<StoryFigures, K>) => Closest | undefined;
  noun?: Noun;
}

interface Bundling {
  per: number;
  object: string;
  each?: string;
}

interface Counted {
  objects: LevelObjects;
  bundles: Bundling[];
  unit?: string;
}

const bundleNamed = ({ per, object, each }: Bundling): string =>
  `${inWords(per)}${each ? ` ${plural(per, each)}` : ''} per ${object}`;

const bundled = (copy: LevelCopy, { bundles, unit }: Counted): LevelCopy => {
  const named = bundles.filter(({ per }) => per > 1).map(bundleNamed);
  return named.length > 0 && copy.counter
    ? { ...copy, counter: { ...copy.counter, unit: unit ?? copy.counter.unit, per: named.join(', ') } }
    : copy;
};

interface LevelBuilder {
  shown: (figures: StoryFigures) => boolean;
  build: (figures: StoryFigures, run: RunInfo) => Omit<StoryLevel, 'hud'>;
}

export const seenBy = ({ visitorCopy, ...story }: StoryLevel, visitor: boolean): StoryLevel =>
  visitor && visitorCopy ? { ...story, copy: visitorCopy } : story;

const read = <K extends keyof StoryFigures>(figures: StoryFigures, reads: readonly K[]): Pick<StoryFigures, K> =>
  Object.fromEntries(reads.map((key) => [key, figures[key]])) as Pick<StoryFigures, K>;

const level = <K extends keyof StoryFigures>(spec: LevelSpec<K>): LevelBuilder => ({
  shown: (figures) => spec.shown?.(read(figures, spec.reads)) ?? true,
  build: (figures, run) => {
    const own = read(figures, spec.reads);
    const counted = spec.objects?.(own, run);
    const signHref = spec.signHref?.(own, run);
    const copy = spec.copy(own, run);
    const place = spec.place?.(own, counted?.objects, run);
    return {
      id: spec.id,
      name: spec.name,
      objective: spec.objective,
      about: spec.about,
      ...(spec.code && { code: spec.code(own) }),
      copy: counted ? bundled(copy, counted) : copy,
      ...(spec.visitorCopy && { visitorCopy: spec.visitorCopy(own, copy) }),
      ...(counted && { objects: counted.objects }),
      ...(spec.hours && { hours: spec.hours(own) }),
      ...(spec.stone && { stone: spec.stone(own) }),
      ...(spec.months && { months: spec.months(own) }),
      ...(spec.sign && { sign: spec.sign(own) }),
      ...(signHref && { signHref }),
      ...(place && { place }),
      ...(spec.closest?.(own) && { closest: spec.closest(own) }),
      ...(spec.noun && { noun: spec.noun }),
    };
  },
});

const monthLinesOf = (
  monthly: readonly number[],
  { per, count }: Bundle,
  each: Noun,
): { monthLines: number[]; monthLabels: string[] } => {
  let merged = 0;
  const lines = new Map<number, string>();
  monthly.forEach((month, i) => {
    merged += month;
    const line = Math.ceil(merged / per);
    if (line > 0 && line < count && !lines.has(line))
      lines.set(line, `${MONTH_ABBREVIATIONS[i]} · ${month} ${nounOf(month, each)}`);
  });
  return { monthLines: [...lines.keys()], monthLabels: [...lines.values()] };
};

const shortDate = (day: string) => `${MONTH_ABBREVIATIONS[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8, 10))}`;

const streakLabel = ({ longestStreak }: Pick<StoryFigures, 'longestStreak'>): string | undefined =>
  longestStreak && longestStreak.days >= STREAK_NAMED
    ? `${shortDate(longestStreak.from)} – ${shortDate(longestStreak.to)} · ${longestStreak.days} days`
    : undefined;

const padded = (count: number, width = 3): string => String(count).padStart(width, '0');

const glowBuds = (
  { dailyContributions, longestStreak }: Pick<StoryFigures, 'dailyContributions' | 'longestStreak'>,
  { per }: Bundle,
): GlowBud[] => {
  const days = dailyContributions.flatMap((count, day) => (count > 0 ? [day] : []));
  const from = longestStreak && longestStreak.days >= STREAK_NAMED ? dayOfYear(longestStreak.from) - 1 : -1;
  const inStreak = (day: number) => longestStreak !== null && day >= from && day < from + longestStreak.days;
  return Array.from({ length: Math.ceil(days.length / per) }, (_, i) => {
    const bundle = days.slice(i * per, i * per + per);
    return { day: bundle[0] ?? 0, units: bundle.length, streak: from >= 0 && bundle.some(inStreak) };
  });
};

const CLASS_CODES: Record<ArchetypeKey, string> = {
  guardian: 'GRD',
  mentor: 'MNT',
  engine: 'ENG',
  pioneer: 'PNR',
  refactorer: 'RFC',
  artisan: 'ART',
};

const noun = (one: string, many = `${one}s`): Noun => ({ one, many });

const SIGNAL_NOUNS: Record<ArchetypeKey, TallyNouns> = {
  guardian: [noun('approval'), noun('issue or MR opened', 'issues and MRs opened')],
  mentor: [noun('person', 'people'), noun('comment or approval', 'comments and approvals')],
  engine: [noun('contribution'), noun('active day')],
  pioneer: [noun('issue or MR opened', 'issues and MRs opened'), noun('contribution')],
  refactorer: [noun('issue or MR closed', 'issues and MRs closed'), noun('contribution')],
  artisan: [noun('design'), noun('contribution')],
};

const SHARES: ReadonlySet<ArchetypeKey> = new Set(['pioneer', 'refactorer', 'artisan']);

const talliesOf = (figures: ArchetypeFigures, { key, readOn }: Archetype): readonly [Tallied, Tallied] => {
  if (readOn === 'code')
    return [
      { count: figures.totalReviewedMRs, noun: noun('review') },
      { count: figures.totalMergedMRs, noun: noun('change') },
    ];
  const { numerator, denominator } = collaborationTermsOf(figures)[key];
  const [over, under] = SIGNAL_NOUNS[key];
  return [
    { count: numerator, noun: over },
    { count: denominator, noun: under },
  ];
};

const CLASS_ABOUT = 'your type of contributor';

const yourClass: LevelBuilder = {
  shown: () => true,
  build: (figures, { archetype }) => {
    const own = read(figures, ARCHETYPE_READS);
    const tallies = talliesOf(own, archetype);
    return {
      id: 'your-class',
      name: 'Your class',
      objective: 'Receive your reading',
      about: CLASS_ABOUT,
      code: `CLS/${CLASS_CODES[archetype.key]}`,
      copy: yourClassCopy(own, archetype, tallies, archetype.readOn === 'collaboration' && SHARES.has(archetype.key)),
      archetype,
      tallies,
    };
  },
};

const boot = level({
  id: 'boot',
  name: 'Boot',
  objective: 'Boot the runner',
  about: 'your year on GitLab, in levels',
  reads: [],
  code: () => 'SYS/BOOT',
  copy: (_, { context, total, route }) =>
    context.sample
      ? sampleBootCopy(context.gitlabYear, total, context.sample)
      : bootCopy(
          context.reader.username,
          context.gitlabYear,
          total,
          route,
          pageOn(context.instanceUrl, context.reader.username),
        ),
});

const dayOne = (facts: PrivateYearFacts): LevelBuilder => ({
  shown: () => true,
  build: (_, { context }) => ({
    id: 'first-commit',
    name: 'Day one',
    objective: 'Find where you started',
    about: 'the day you joined GitLab',
    code: 'USR/JOIN',
    stone: facts.joined.year,
    copy: dayOneCopy(facts, context.gitlabYear),
  }),
});

const privateClass: LevelBuilder = {
  shown: () => true,
  build: (_, { archetype }) => ({
    id: 'your-class',
    name: 'Your class',
    objective: 'Receive your reading',
    about: CLASS_ABOUT,
    code: `CLS/${CLASS_CODES[archetype.key]}`,
    copy: privateClassCopy(archetype),
    archetype,
  }),
};

const firstCommit = level({
  id: 'first-commit',
  name: 'First commit',
  objective: 'Trace the first signal',
  about: 'the first change you merged',
  reads: ['firstMergedOn', 'firstMergedTitle', 'firstMergedUrl', 'totalMergedMRs'],
  shown: ({ firstMergedOn, totalMergedMRs }) => firstMergedOn !== null && totalMergedMRs > 0,
  code: ({ firstMergedOn }) => `EVT/DAY-${padded(firstMergedOn ? dayOfYear(firstMergedOn) : 0)}`,
  copy: ({ firstMergedOn, firstMergedTitle, firstMergedUrl }) =>
    firstCommitCopy(firstMergedOn ?? '', firstMergedTitle, firstMergedUrl ?? undefined),
  stone: ({ firstMergedOn }) => (firstMergedOn ?? '').slice(5).replace('-', '/'),
});

const firstContribution = level({
  id: 'first-commit',
  name: 'First contribution',
  objective: 'Trace the first signal',
  about: 'your first contribution',
  reads: ['firstContribution'],
  shown: ({ firstContribution }) => firstContribution !== null,
  code: ({ firstContribution }) => `EVT/DAY-${padded(firstContribution ? dayOfYear(firstContribution.on) : 0)}`,
  copy: ({ firstContribution }, { context }) =>
    firstContributionCopy(
      firstContribution ?? { on: '', action: 'commented', project: null, path: null },
      projectPage(
        context,
        firstContribution ? { name: firstContribution.project, path: firstContribution.path } : undefined,
      ),
    ),
  stone: ({ firstContribution }) => (firstContribution?.on ?? '').slice(5).replace('-', '/'),
});

const boardwalk = level({
  id: 'boardwalk',
  name: 'Boardwalk',
  objective: 'Lay the boardwalk',
  about: 'the changes you merged',
  reads: ['totalMergedMRs', 'monthlyMerges', 'longestRoad'],
  shown: ({ totalMergedMRs }) => totalMergedMRs > 0,
  code: ({ totalMergedMRs }) => `MR/${padded(totalMergedMRs)}`,
  copy: ({ totalMergedMRs, longestRoad }) => boardwalkCopy(totalMergedMRs, longestRoad),
  objects: ({ totalMergedMRs, monthlyMerges }) => {
    const planks = objectsWithin('plank', totalMergedMRs);
    return {
      objects: { planks: { ...planks, ...monthLinesOf(monthlyMerges, planks, CHANGES) } },
      bundles: [{ per: planks.per, object: 'plank' }],
      unit: plural(totalMergedMRs, 'change'),
    };
  },
});

const commentsOf = ({ contributionsBy }: Pick<StoryFigures, 'contributionsBy'>) => contributionsBy.commented ?? 0;

const commentWalk = level({
  id: 'boardwalk',
  name: 'Boardwalk',
  objective: 'Lay the boardwalk',
  about: 'the comments you left',
  reads: ['contributionsBy', 'monthlyComments'],
  shown: (figures) => commentsOf(figures) > 0,
  code: (figures) => `CMT/${padded(commentsOf(figures))}`,
  copy: (figures) => commentsCopy(commentsOf(figures)),
  objects: (figures) => {
    const comments = commentsOf(figures);
    const planks = objectsWithin('plank', comments);
    return {
      objects: { planks: { ...planks, ...monthLinesOf(figures.monthlyComments, planks, noun('comment')) } },
      bundles: [{ per: planks.per, object: 'plank' }],
      unit: plural(comments, 'comment'),
    };
  },
});

const studio = level({
  id: 'studio',
  name: 'The studio',
  objective: 'Sign it off',
  about: 'your approvals and designs',
  reads: ['contributionsBy'],
  shown: ({ contributionsBy: { approved = 0, design = 0 } }) => approved > 0 || design > 0,
  code: ({ contributionsBy: { approved = 0, design = 0 } }) =>
    design > 0 ? `DSN/${padded(design)}` : `APR/${padded(approved)}`,
  copy: ({ contributionsBy: { approved = 0, design = 0 } }) => studioCopy(approved, design),
  objects: ({ contributionsBy: { approved = 0, design = 0 } }) => {
    const stamps = objectsOf('stamp', approved);
    const easels = objectsOf('easel', design);
    return {
      objects: { stamps, easels },
      bundles: [design > 0 ? { per: easels.per, object: 'easel' } : { per: stamps.per, object: 'stamp' }],
      unit: design > 0 ? plural(design, 'design') : plural(approved, 'approval'),
    };
  },
});

const glowWater = level({
  id: 'glow-water',
  name: 'Glow water',
  objective: 'Light the glow water',
  about: 'the days you were active',
  reads: ['contributions', 'activeDays', 'longestStreak', 'dailyContributions'],
  shown: ({ contributions, activeDays }) => contributions > 0 && activeDays > 0,
  code: ({ contributions }) => `CTB/${padded(contributions)}`,
  copy: (figures) => glowWaterCopy(figures, objectsOf('light', figures.activeDays).per),
  objects: ({ activeDays }) => {
    const lights = objectsOf('light', activeDays);
    return { objects: { lights }, bundles: [{ per: lights.per, object: 'light' }], unit: plural(activeDays, 'day') };
  },
  place: (figures, objects) => {
    const streak = streakLabel(figures);
    return {
      glow: { buds: glowBuds(figures, objects?.lights ?? { per: 1, count: 0 }), ...(streak && { streak }) },
    };
  },
});

const duoBay = level({
  id: 'duo-bay',
  name: 'Duo bay',
  objective: 'Watch Duo work',
  about: 'your changes reviewed with Duo',
  reads: ['duoReviewedMRs'],
  shown: ({ duoReviewedMRs }) => duoReviewedMRs >= 1,
  code: ({ duoReviewedMRs }) => `DUO/${padded(duoReviewedMRs)}`,
  copy: ({ duoReviewedMRs }) => duoBayCopy(duoReviewedMRs),
  objects: ({ duoReviewedMRs }) => {
    const letters = objectsOf('letter', duoReviewedMRs);
    return { objects: { letters }, bundles: [{ per: letters.per, object: 'letter' }] };
  },
});

const firstLight = level({
  id: 'first-light',
  name: 'First light',
  objective: 'Read the clock',
  about: 'the hours you were busiest',
  reads: ['hourly'],
  shown: ({ hourly }) => busiestSpanOf(hourly) !== undefined,
  code: ({ hourly }) => `CLK/${(busiestSpanOf(hourly)?.from ?? 0) + BUSIEST_SPAN / 2 < 12 ? 'AM' : 'PM'}`,
  copy: ({ hourly }) => {
    const span = busiestSpanOf(hourly) ?? { from: 6, to: 6 + BUSIEST_SPAN };
    const total = hourly.reduce((sum, count) => sum + count, 0);
    const within = hourly.slice(span.from, span.to).reduce((sum, count) => sum + count, 0);
    return firstLightCopy(dayPartOf(span.from + 1), span, Math.round((within / Math.max(total, 1)) * 100));
  },
  visitorCopy: ({ hourly }, copy) => ({
    ...copy,
    arrival: firstLightVisitorArrival(busiestSpanOf(hourly) ?? { from: 6, to: 6 + BUSIEST_SPAN }),
  }),
  hours: ({ hourly }) => busiestSpanOf(hourly) ?? { from: 6, to: 6 + BUSIEST_SPAN },
});

const camp = level({
  id: 'camp',
  name: 'Camp',
  objective: 'Make camp',
  about: 'where you merged the most',
  reads: ['projectMerges', 'totalMergedMRs'],
  shown: ({ projectMerges, totalMergedMRs }) => (projectMerges[0]?.merged ?? 0) > 0 && totalMergedMRs > 0,
  code: ({ projectMerges }) => `BASE/${padded(projectMerges[0]?.merged ?? 0)}`,
  copy: ({ projectMerges: [top], totalMergedMRs }, { context }) =>
    campCopy({ name: top?.name ?? null, count: top?.merged ?? 0 }, totalMergedMRs, CHANGES, projectPage(context, top)),
  objects: ({ projectMerges, totalMergedMRs }) => {
    const blocks = objectsWithin('block', totalMergedMRs);
    const lit = Math.ceil((projectMerges[0]?.merged ?? 0) / blocks.per);
    return { objects: { blocks: { ...blocks, lit } }, bundles: [{ per: blocks.per, object: 'block' }] };
  },
  sign: ({ projectMerges }) => projectMerges[0]?.name ?? '',
  signHref: ({ projectMerges }, { context }) => mergedIn(context, projectMerges[0]),
});

const allPublicly = ({ projectContributions }: Pick<StoryFigures, 'projectContributions'>) =>
  projectContributions.reduce((sum, { contributions }) => sum + contributions, 0);

const contributionCamp = level({
  id: 'camp',
  name: 'Camp',
  objective: 'Make camp',
  about: 'where you worked the most',
  reads: ['projectContributions'],
  shown: ({ projectContributions }) => projectContributions.length > 0,
  code: ({ projectContributions }) => `BASE/${padded(projectContributions[0]?.contributions ?? 0)}`,
  copy: (figures, { context }) => {
    const [top] = figures.projectContributions;
    return campCopy(
      { name: top?.name ?? null, count: top?.contributions ?? 0 },
      allPublicly(figures),
      CONTRIBUTIONS,
      projectPage(context, top),
    );
  },
  objects: (figures) => {
    const blocks = objectsWithin('block', allPublicly(figures));
    const lit = Math.ceil((figures.projectContributions[0]?.contributions ?? 0) / blocks.per);
    return { objects: { blocks: { ...blocks, lit } }, bundles: [{ per: blocks.per, object: 'block' }] };
  },
  sign: ({ projectContributions }) => projectContributions[0]?.name ?? '',
  signHref: ({ projectContributions }, { context }) => projectPage(context, projectContributions[0]),
});

const mergedRows = (context: StoryContext, projects: StoryFigures['projectMerges']) =>
  projects.map((project) => {
    const href = mergedIn(context, project);
    return { name: project.name, merged: project.merged, ...(href && { href }) };
  });

const contributedRows = (context: StoryContext, projects: StoryFigures['projectContributions']) =>
  projects.map((project) => {
    const href = projectPage(context, project);
    return { name: project.name, merged: project.contributions, ...(href && { href }) };
  });

const towersOf = (rows: ReturnType<typeof mergedRows>): Beacon[] =>
  beaconsOf(rows, objectsOf('pillar', rows.length).per);

const beacons = level({
  id: 'beacons',
  name: 'Beacons',
  objective: 'Light the beacons',
  about: 'other projects you merged into',
  reads: ['projectMerges'],
  shown: ({ projectMerges }) => projectMerges.length > 1,
  code: ({ projectMerges }) => `PRJ/${padded(projectMerges.length - 1)}`,
  copy: ({ projectMerges }, { context }) =>
    beaconsCopy(
      projectMerges.slice(1).map(({ name, merged }) => ({ name, count: merged })),
      CHANGES,
      objectsOf('pillar', projectMerges.length - 1).per > 1 ? undefined : projectPage(context, projectMerges[1]),
    ),
  objects: ({ projectMerges }, { context }) => {
    const pillars = objectsOf('pillar', projectMerges.length - 1);
    return {
      objects: { pillars, beacons: beaconsOf(mergedRows(context, projectMerges.slice(1)), pillars.per) },
      bundles: [{ per: pillars.per, object: 'beacon' }],
      unit: plural(projectMerges.length - 1, 'project'),
    };
  },
});

const contributionBeacons = level({
  id: 'beacons',
  name: 'Beacons',
  objective: 'Light the beacons',
  about: 'other projects you worked on',
  reads: ['projectContributions'],
  shown: ({ projectContributions }) => projectContributions.length > 1,
  code: ({ projectContributions }) => `PRJ/${padded(projectContributions.length - 1)}`,
  copy: ({ projectContributions }, { context }) =>
    beaconsCopy(
      projectContributions.slice(1).map(({ name, contributions }) => ({ name, count: contributions })),
      CONTRIBUTIONS,
      objectsOf('pillar', projectContributions.length - 1).per > 1
        ? undefined
        : projectPage(context, projectContributions[1]),
    ),
  objects: ({ projectContributions }, { context }) => {
    const others = projectContributions.slice(1);
    const pillars = objectsOf('pillar', others.length);
    return {
      objects: {
        pillars,
        beacons: beaconsOf(contributedRows(context, others), pillars.per),
      },
      bundles: [{ per: pillars.per, object: 'beacon' }],
      unit: plural(others.length, 'project'),
    };
  },
  noun: CONTRIBUTIONS,
});

const bigClimb = level({
  id: 'big-climb',
  name: 'The big climb',
  objective: 'Find the peak month',
  about: 'your busiest month',
  reads: ['monthlyMerges', 'pipelineMarathon'],
  shown: ({ monthlyMerges }) => monthlyMerges.some((merged) => merged > 0),
  code: ({ monthlyMerges }) => `PK/${padded(monthlyMerges.indexOf(Math.max(...monthlyMerges)) + 1, 2)}`,
  copy: ({ monthlyMerges, pipelineMarathon }) => bigClimbCopy(monthlyMerges, CHANGES, pipelineMarathon),
  months: ({ monthlyMerges }) => monthlyMerges,
});

const contributionClimb = level({
  id: 'big-climb',
  name: 'The big climb',
  objective: 'Find the peak month',
  about: 'your busiest month',
  reads: ['monthlyContributions'],
  shown: ({ monthlyContributions }) => monthlyContributions.some((count) => count > 0),
  code: ({ monthlyContributions }) =>
    `PK/${padded(monthlyContributions.indexOf(Math.max(...monthlyContributions)) + 1, 2)}`,
  copy: ({ monthlyContributions }) => bigClimbCopy(monthlyContributions, CONTRIBUTIONS),
  months: ({ monthlyContributions }) => monthlyContributions,
  noun: CONTRIBUTIONS,
});

const stiltVillage = level({
  id: 'stilt-village',
  name: 'Stilt village',
  objective: 'Light the village',
  about: 'who you worked with most',
  reads: ['uniqueCollaborators', 'topCollaborators', 'mostDiscussed'],
  shown: ({ uniqueCollaborators, topCollaborators }) => uniqueCollaborators > 0 && totalExchanges(topCollaborators) > 0,
  code: ({ topCollaborators }) => `RV/${padded(totalExchanges(topCollaborators))}`,
  copy: (figures, { context }) =>
    stiltVillageCopy(figures, pageOn(context.instanceUrl, figures.topCollaborators[0]?.username)),
  objects: ({ topCollaborators }, { context }) => {
    const houses = objectsOf('house', topCollaborators.length);
    const lit = Array.from({ length: houses.count }, (_, i) =>
      totalExchanges(topCollaborators.slice(i * houses.per, (i + 1) * houses.per)),
    );
    const { per } = objectsOf('window', Math.max(0, ...lit));
    const people = topCollaborators.map((person) => {
      const href = pageOn(context.instanceUrl, person.username);
      return { ...person, ...(href && { href }) };
    });
    return {
      objects: {
        houses,
        teammates: teammatesOf(people, houses.per),
        windows: { per, counts: lit.map((exchanges) => Math.ceil(exchanges / per)) },
      },
      bundles: [
        { per, object: 'window' },
        { per: houses.per, object: 'house', each: 'teammate' },
      ],
    };
  },
  closest: ({ topCollaborators: [top] }) => top && { username: top.username, exchanges: top.exchanges },
});

const complex = level({
  id: 'complex',
  name: 'The complex',
  objective: 'Light the network',
  about: 'your projects and people',
  reads: ['projectMerges', 'uniqueCollaborators', 'issueCount', 'commentCount', 'stillOpen'],
  shown: ({ projectMerges }) => projectMerges.length > 0,
  code: ({ projectMerges, uniqueCollaborators }) => `NET/${padded(projectMerges.length + uniqueCollaborators)}`,
  copy: (figures, { context }) => complexCopy(figures, projectPage(context, figures.projectMerges[0])),
  place: ({ projectMerges, uniqueCollaborators }, _, { context }) => ({
    network: {
      towers: projectMerges.length - 1,
      people: uniqueCollaborators,
      named: towersOf(mergedRows(context, projectMerges.slice(1))),
    },
  }),
});

const contributionComplex = level({
  id: 'complex',
  name: 'The complex',
  objective: 'Light the network',
  about: 'your projects and people',
  reads: ['projectContributions', 'uniqueCollaborators', 'contributionsBy', 'stillOpen'],
  shown: ({ projectContributions }) => projectContributions.length > 0,
  code: ({ projectContributions, uniqueCollaborators }) =>
    `NET/${padded(projectContributions.length + uniqueCollaborators)}`,
  copy: (figures, { context }) =>
    collaborationComplexCopy(
      figures.projectContributions.length,
      figures.projectContributions[0]?.name ?? null,
      figures,
      projectPage(context, figures.projectContributions[0]),
    ),
  place: ({ projectContributions, uniqueCollaborators }, _, { context }) => ({
    network: {
      towers: projectContributions.length - 1,
      people: uniqueCollaborators,
      named: towersOf(contributedRows(context, projectContributions.slice(1))),
    },
  }),
  noun: CONTRIBUTIONS,
});

const branchesOf = (total: number): number[] =>
  Array.from(
    { length: CANAL_BRANCHES },
    (_, i) => Math.floor((total * (i + 1)) / CANAL_BRANCHES) - Math.floor((total * i) / CANAL_BRANCHES),
  );

const canal = level({
  id: 'canal',
  name: 'The canal',
  objective: 'Open the pipes',
  about: 'how fast your changes merged',
  reads: ['monthlyMerges', 'medianMergeHours', 'totalMergedMRs'],
  shown: ({ monthlyMerges }) => monthlyMerges.some((merged) => merged > 0),
  code: () => 'MAIN/HEAD',
  copy: canalCopy,
  place: ({ totalMergedMRs }) => ({
    canal: {
      branches: branchesOf(totalMergedMRs),
      toasts: { each: noun('change merged', 'changes merged'), done: 'Merged to main' },
    },
  }),
});

const contributionCanal = level({
  id: 'canal',
  name: 'The canal',
  objective: 'Open the pipes',
  about: 'the months you were active',
  reads: ['monthlyContributions'],
  shown: ({ monthlyContributions }) => monthlyContributions.some((count) => count > 0),
  code: ({ monthlyContributions }) => `FLOW/${padded(monthlyContributions.filter((count) => count > 0).length, 2)}`,
  copy: ({ monthlyContributions }) => flowCopy(monthlyContributions),
  place: ({ monthlyContributions }) => ({
    canal: {
      branches: branchesOf(monthlyContributions.reduce((sum, count) => sum + count, 0)),
      toasts: { each: noun('contribution poured in', 'contributions poured in'), done: 'Every pipe open' },
    },
  }),
});

const workshop = level({
  id: 'achievements',
  name: 'The workshop',
  objective: 'Light the reactors',
  about: 'the awards you earned',
  reads: [
    'achievements',
    'privateAwards',
    'contributorLevelAwarded',
    'contributorLevelMonth',
    'contributorJourneyTag',
    'contributorLevelHeld',
    'contributorLevelHeldSince',
  ],
  shown: ({ achievements }) => achievements.length > 0,
  copy: (figures) => achievementsCopy(figures),
  objects: ({ achievements }) => ({ objects: { frames: framesOf(achievements) }, bundles: [] }),
  place: ({ contributorLevelAwarded, contributorLevelHeld }) => ({
    workshop: {
      tier: contributorLevelAwarded,
      held: contributorLevelAwarded === null ? contributorLevelHeld : null,
    },
  }),
});

const ROUTES: Record<PlayedRoute, readonly LevelBuilder[]> = {
  code: [
    boot,
    firstCommit,
    boardwalk,
    glowWater,
    firstLight,
    duoBay,
    stiltVillage,
    camp,
    beacons,
    bigClimb,
    complex,
    canal,
    workshop,
    yourClass,
  ],
  collaboration: [
    boot,
    firstContribution,
    commentWalk,
    glowWater,
    firstLight,
    duoBay,
    studio,
    stiltVillage,
    contributionCamp,
    contributionBeacons,
    contributionClimb,
    contributionComplex,
    contributionCanal,
    workshop,
    yourClass,
  ],
};

const shownClause = (clause: readonly Phrase[]): boolean =>
  clause.every((phrase) => typeof phrase === 'string' || phrase.figure !== undefined);

const withheldDropped = ({ headline, body, moment }: LevelCopyText): LevelCopyText => ({
  headline: shownClause(headline) ? headline : [],
  body: body.filter(shownClause),
  ...(moment && shownClause(moment) && { moment }),
});

const levelCopyShown = ({ arrival, payoff, tally, ...rest }: LevelCopy): LevelCopy => ({
  ...rest,
  arrival: withheldDropped(arrival),
  ...(payoff && { payoff: withheldDropped(payoff) }),
  ...(tally && { tally: tally.filter(shownClause) }),
});

const numbered = (
  builders: readonly LevelBuilder[],
  figures: StoryFigures,
  context: StoryContext,
  archetype: Archetype,
  route: Route,
): StoryLevel[] => {
  const total = builders.length;
  return builders.map((builder, index) => {
    const built = builder.build(figures, { context, archetype, route, total });
    const hud = { number: index + 1, total, ...(context.sample && { sample: SAMPLE_NAMES[context.sample] }) };
    return { ...built, copy: levelCopyShown(built.copy), hud } as StoryLevel;
  });
};

export const storyLevels = (
  figures: StoryFigures,
  context: StoryContext,
  archetype: Archetype,
  route: PlayedRoute,
): StoryLevel[] =>
  numbered(
    ROUTES[route].filter((builder) => builder.shown(figures)),
    figures,
    context,
    archetype,
    route,
  );

export const privateYearLevels = (
  figures: StoryFigures,
  context: StoryContext,
  archetype: Archetype,
  facts: PrivateYearFacts,
): StoryLevel[] => numbered([boot, dayOne(facts), privateClass], figures, context, archetype, 'private');
