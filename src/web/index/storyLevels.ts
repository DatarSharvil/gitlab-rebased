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
  type BootClose,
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
  type Measure,
  type Noun,
  nounOf,
  privateBootCopy,
  privateClassCopy,
  STREAK_NAMED,
  stiltVillageCopy,
  type Tallied,
  type TallyNouns,
  totalExchanges,
  uncountedCopy,
  yourClassCopy,
} from './levelCopy';
import {
  type Beacon,
  type Bundle,
  beaconsOf,
  CEILINGS,
  distinctlyNamed,
  framesOf,
  type LevelObjects,
  objectsOf,
  objectsWithin,
  teammatesOf,
} from './levelObjects';
import { inWords, type LevelCopyText, type Phrase, plural } from './phrases';
import type { PrivateYearFacts } from './privateYear';
import { inTheSampleVoice } from './sampleVoice';
import { SAMPLE_YEAR, type SampleYear } from './sampleYears';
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
}

export const pageOn = (instanceUrl: string | undefined, path: string | null | undefined): string | undefined =>
  instanceUrl && path ? `${instanceUrl}/${path}` : undefined;

const projectPage = (
  { instanceUrl }: StoryContext,
  project: { name: string | null; path: string | null } | undefined,
): string | undefined => (project?.name ? pageOn(instanceUrl, project.path) : undefined);

const mergedBetween = (
  page: string | undefined,
  { reader }: StoryContext,
  after: string,
  before: string,
): string | undefined => {
  // GitLab 18.6 added merged_after and merged_before to the merge request list; older versions ignore them.
  const query = new URLSearchParams({
    state: 'merged',
    author_username: reader.username,
    merged_after: after,
    merged_before: before,
  });
  return page && `${page}/-/merge_requests?${query}`;
};

const firstOfMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);

const mergedIn = (
  context: StoryContext,
  project: { name: string | null; path: string | null } | undefined,
): string | undefined => {
  const year = Number(context.gitlabYear);
  return mergedBetween(projectPage(context, project), context, firstOfMonth(year, 0), firstOfMonth(year + 1, 0));
};

export type StoryLevel = LevelBase &
  (
    | { id: Exclude<LevelId, 'your-class'> }
    | { id: 'your-class'; archetype: Archetype; tallies?: readonly [Tallied, Tallied] }
  );

interface RunInfo {
  context: StoryContext;
  archetype: Archetype;
  privateYear: boolean;
  total: number;
}

type Said<K extends keyof StoryFigures> = string | ((figures: Pick<StoryFigures, K>) => string);

interface LevelSpec<K extends keyof StoryFigures> {
  id: Exclude<LevelId, 'your-class'>;
  name: Said<K>;
  objective: string;
  about: Said<K>;
  reads: readonly K[];
  has?: (figures: Pick<StoryFigures, K>) => boolean;
  code?: (figures: Pick<StoryFigures, K>) => string;
  idle?: string;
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
  noun?: (figures: Pick<StoryFigures, K>) => Noun | undefined;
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
  build: (figures: StoryFigures, run: RunInfo) => Omit<StoryLevel, 'hud'>;
}

export const seenBy = ({ visitorCopy, ...story }: StoryLevel, visitor: boolean): StoryLevel =>
  visitor && visitorCopy ? { ...story, copy: visitorCopy } : story;

const read = <K extends keyof StoryFigures>(figures: StoryFigures, reads: readonly K[]): Pick<StoryFigures, K> =>
  Object.fromEntries(reads.map((key) => [key, figures[key]])) as Pick<StoryFigures, K>;

const said = <K extends keyof StoryFigures>(line: Said<K>, figures: Pick<StoryFigures, K>): string =>
  typeof line === 'string' ? line : line(figures);

const level = <K extends keyof StoryFigures>(spec: LevelSpec<K>): LevelBuilder => ({
  build: (figures, run) => {
    const own = read(figures, spec.reads);
    const has = spec.has?.(own) ?? true;
    const counted = spec.objects?.(own, run);
    const signHref = spec.signHref?.(own, run);
    const copy = has || spec.id === 'boot' ? spec.copy(own, run) : uncountedCopy(spec.id);
    const code = has ? spec.code?.(own) : spec.idle;
    const place = spec.place?.(own, counted?.objects, run);
    const noun = spec.noun?.(own);
    return {
      id: spec.id,
      name: said(spec.name, own),
      objective: spec.objective,
      about: said(spec.about, own),
      ...(code && { code }),
      copy: counted ? bundled(copy, counted) : copy,
      ...(has && spec.visitorCopy && { visitorCopy: spec.visitorCopy(own, copy) }),
      ...(counted && { objects: counted.objects }),
      ...(spec.hours && { hours: spec.hours(own) }),
      ...(spec.stone && { stone: spec.stone(own) }),
      ...(spec.months && { months: spec.months(own) }),
      ...(spec.sign && { sign: spec.sign(own) }),
      ...(signHref && { signHref }),
      ...(place && { place }),
      ...(spec.closest?.(own) && { closest: spec.closest(own) }),
      ...(noun && { noun }),
    };
  },
});

interface MonthLine {
  label: string;
  href?: string | null;
}

type MonthLinked = (month: number, count: number, label: string) => MonthLine;

const monthLinesOf = (
  monthly: readonly number[],
  { per, count }: Bundle,
  each: Noun,
  linked?: MonthLinked,
): { monthLines: number[]; monthLabels: string[]; monthHrefs?: (string | null)[] } => {
  let merged = 0;
  const lines = new Map<number, MonthLine>();
  monthly.forEach((month, i) => {
    merged += month;
    const line = Math.ceil(merged / per);
    const label = `${MONTH_ABBREVIATIONS[i]} · ${month} ${nounOf(month, each)}`;
    if (line > 0 && line < count && !lines.has(line)) lines.set(line, linked?.(i, month, label) ?? { label });
  });
  const found = [...lines.values()];
  return {
    monthLines: [...lines.keys()],
    monthLabels: found.map(({ label }) => label),
    ...(linked && { monthHrefs: found.map(({ href }) => href ?? null) }),
  };
};

const topGroupMonths = (
  { groupMerges: [top] }: Pick<StoryFigures, 'groupMerges'>,
  context: StoryContext,
): MonthLinked | undefined => {
  const page = top && pageOn(context.instanceUrl, `groups/${top.group}`);
  if (!top || !page) return undefined;
  const year = Number(context.gitlabYear);
  return (month, count, label) => {
    const inTop = top.monthly[month] ?? 0;
    if (inTop === 0) return { label };
    return {
      label: inTop < count ? `${label} · ${inTop} in ${top.group}` : label,
      href: mergedBetween(page, context, firstOfMonth(year, month), firstOfMonth(year, month + 1)),
    };
  };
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

const merging = ({ totalMergedMRs }: Pick<StoryFigures, 'totalMergedMRs'>): boolean => totalMergedMRs > 0;

const bootClose = (figures: Pick<StoryFigures, 'totalMergedMRs'>, { archetype }: RunInfo): BootClose =>
  merging(figures) && archetype.readOn === 'code' ? 'builder' : 'collaborator';

const boot = level({
  id: 'boot',
  name: 'Boot',
  objective: 'Boot the runner',
  about: 'your year on GitLab, in levels',
  reads: ['totalMergedMRs'],
  code: () => 'SYS/BOOT',
  copy: (figures, run) => {
    const { context, total } = run;
    const profile = pageOn(context.instanceUrl, context.reader.username);
    return run.privateYear
      ? privateBootCopy(context.reader.username, context.gitlabYear, total, profile)
      : bootCopy(context.reader.username, context.gitlabYear, total, bootClose(figures, run), profile);
  },
});

const dayOne = (facts: PrivateYearFacts): LevelBuilder => ({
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

type FirstSignal = Pick<StoryFigures, 'firstMergedOn' | 'totalMergedMRs' | 'firstContribution'>;

const firstSignalOn = (figures: FirstSignal): string | null =>
  merging(figures) ? figures.firstMergedOn : (figures.firstContribution?.on ?? null);

const firstCommit = level({
  id: 'first-commit',
  name: (figures) => (merging(figures) ? 'First commit' : 'First contribution'),
  objective: 'Trace the first signal',
  about: (figures) => {
    if (merging(figures)) return 'the first change you merged';
    return figures.firstContribution ? 'your first contribution' : 'where your year began';
  },
  reads: ['firstMergedOn', 'firstMergedTitle', 'firstMergedUrl', 'totalMergedMRs', 'firstContribution'],
  has: (figures) => firstSignalOn(figures) !== null,
  idle: 'EVT/START',
  code: (figures) => `EVT/DAY-${padded(dayOfYear(firstSignalOn(figures) ?? ''))}`,
  copy: (figures, { context }) => {
    const { firstMergedOn, firstMergedTitle, firstMergedUrl, firstContribution } = figures;
    if (merging(figures)) return firstCommitCopy(firstMergedOn ?? '', firstMergedTitle, firstMergedUrl ?? undefined);
    const first = firstContribution ?? { on: '', action: 'commented', project: null, path: null };
    return firstContributionCopy(first, projectPage(context, { name: first.project, path: first.path }));
  },
  stone: (figures) => (firstSignalOn(figures) ?? '').slice(5).replace('-', '/'),
});

const commentsOf = ({ contributionsBy }: Pick<StoryFigures, 'contributionsBy'>) => contributionsBy.commented ?? 0;

type Planked = Pick<
  StoryFigures,
  'totalMergedMRs' | 'monthlyMerges' | 'longestRoad' | 'contributionsBy' | 'monthlyComments' | 'groupMerges'
>;

const planksOf = (figures: Planked): { count: number; monthly: readonly number[]; each: Noun } =>
  merging(figures)
    ? { count: figures.totalMergedMRs, monthly: figures.monthlyMerges, each: CHANGES }
    : { count: commentsOf(figures), monthly: figures.monthlyComments, each: noun('comment') };

const UNCOUNTED = { planks: 12, houses: 5 } as const;

const boardwalk = level({
  id: 'boardwalk',
  name: 'Boardwalk',
  objective: 'Lay the boardwalk',
  about: (figures) => {
    if (merging(figures)) return 'the changes you merged';
    return commentsOf(figures) > 0 ? 'the comments you left' : 'your way across the water';
  },
  reads: ['totalMergedMRs', 'monthlyMerges', 'longestRoad', 'contributionsBy', 'monthlyComments', 'groupMerges'],
  has: (figures) => planksOf(figures).count > 0,
  idle: 'WALK/OPEN',
  code: (figures) => `${merging(figures) ? 'MR' : 'CMT'}/${padded(planksOf(figures).count)}`,
  copy: (figures) =>
    merging(figures)
      ? boardwalkCopy(figures.totalMergedMRs, figures.longestRoad)
      : commentsCopy(planksOf(figures).count),
  objects: (figures, { context }) => {
    const { count, monthly, each } = planksOf(figures);
    if (count === 0)
      return { objects: { planks: { per: 1, count: UNCOUNTED.planks, monthLines: [], monthLabels: [] } }, bundles: [] };
    const planks = objectsWithin('plank', count);
    return {
      objects: { planks: { ...planks, ...monthLinesOf(monthly, planks, each, topGroupMonths(figures, context)) } },
      bundles: [{ per: planks.per, object: 'plank' }],
      unit: nounOf(count, each),
    };
  },
});

const glowWater = level({
  id: 'glow-water',
  name: 'Glow water',
  objective: 'Light the glow water',
  about: 'the days you were active',
  reads: ['contributions', 'activeDays', 'longestStreak', 'dailyContributions'],
  has: ({ contributions, activeDays }) => contributions > 0 && activeDays > 0,
  idle: 'CTB/WAIT',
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
  about: ({ duoReviewedMRs }) =>
    duoReviewedMRs > 0 ? 'your changes reviewed with Duo' : 'Duo reading your work first',
  reads: ['duoReviewedMRs'],
  has: ({ duoReviewedMRs }) => duoReviewedMRs >= 1,
  idle: 'DUO/READY',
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
  has: ({ hourly }) => busiestSpanOf(hourly) !== undefined,
  idle: 'CLK/DAWN',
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

interface Worked {
  name: string | null;
  count: number;
  path: string | null;
}

interface ProjectsWorked {
  rows: Worked[];
  all: number;
  measure: Measure;
  linked: (context: StoryContext, project: Worked | undefined) => string | undefined;
}

type Projects = Pick<StoryFigures, 'totalMergedMRs' | 'projectMerges' | 'projectContributions'>;

const projectsOf = (figures: Projects): ProjectsWorked => {
  if (merging(figures))
    return {
      rows: figures.projectMerges.map(({ name, merged, path }) => ({ name, count: merged, path })),
      all: figures.totalMergedMRs,
      measure: CHANGES,
      linked: mergedIn,
    };
  const rows = figures.projectContributions.map(({ name, contributions, path }) => ({
    name,
    count: contributions,
    path,
  }));
  return { rows, all: rows.reduce((sum, { count }) => sum + count, 0), measure: CONTRIBUTIONS, linked: projectPage };
};

const PROJECTS: readonly (keyof Projects)[] = ['totalMergedMRs', 'projectMerges', 'projectContributions'];

const measuredIn = (figures: Projects): Noun | undefined => (merging(figures) ? undefined : CONTRIBUTIONS);

const linkedRows = (context: StoryContext, { rows, linked }: ProjectsWorked, from: number) =>
  rows.slice(from).map((project) => {
    const href = linked(context, project);
    return { name: project.name, merged: project.count, ...(href && { href }) };
  });

const towersOf = (context: StoryContext, worked: ProjectsWorked): Beacon[] =>
  beaconsOf(linkedRows(context, { ...worked, rows: distinctlyNamed(worked.rows.slice(0, CEILINGS.pillar + 1)) }, 1), 1);

const camp = level({
  id: 'camp',
  name: 'Camp',
  objective: 'Make camp',
  about: (figures) => (merging(figures) ? 'where you merged the most' : 'where you worked the most'),
  reads: PROJECTS,
  has: (figures) => (projectsOf(figures).rows[0]?.count ?? 0) > 0,
  idle: 'BASE/OPEN',
  code: (figures) => `BASE/${padded(projectsOf(figures).rows[0]?.count ?? 0)}`,
  copy: (figures, { context }) => {
    const { rows, all, measure } = projectsOf(figures);
    const [top] = rows;
    return campCopy({ name: top?.name ?? null, count: top?.count ?? 0 }, all, measure, projectPage(context, top));
  },
  objects: (figures) => {
    const { rows, all } = projectsOf(figures);
    const blocks = objectsWithin('block', all);
    const lit = Math.ceil((rows[0]?.count ?? 0) / blocks.per);
    return { objects: { blocks: { ...blocks, lit } }, bundles: [{ per: blocks.per, object: 'block' }] };
  },
  sign: (figures) => projectsOf(figures).rows[0]?.name ?? '',
  signHref: (figures, { context }) => {
    const worked = projectsOf(figures);
    return worked.linked(context, worked.rows[0]);
  },
});

const beacons = level({
  id: 'beacons',
  name: 'Beacons',
  objective: 'Light the beacons',
  about: (figures) => (merging(figures) ? 'other projects you merged into' : 'other projects you worked on'),
  reads: PROJECTS,
  has: (figures) => projectsOf(figures).rows.length > 1,
  idle: 'PRJ/READY',
  code: (figures) => `PRJ/${padded(projectsOf(figures).rows.length - 1)}`,
  copy: (figures, { context }) => {
    const { rows, measure } = projectsOf(figures);
    const others = rows.slice(1);
    return beaconsCopy(
      others.map(({ name, count }) => ({ name, count })),
      measure,
      objectsOf('pillar', others.length).per > 1 ? undefined : projectPage(context, others[0]),
    );
  },
  objects: (figures, { context }) => {
    const worked = projectsOf(figures);
    const others = Math.max(0, worked.rows.length - 1);
    const pillars = objectsOf('pillar', others);
    return {
      objects: { pillars, beacons: beaconsOf(linkedRows(context, worked, 1), pillars.per) },
      bundles: [{ per: pillars.per, object: 'beacon' }],
      unit: plural(others, 'project'),
    };
  },
  noun: measuredIn,
});

type Monthly = Pick<StoryFigures, 'totalMergedMRs' | 'monthlyMerges' | 'monthlyContributions'>;

const monthsOf = (figures: Monthly): readonly number[] =>
  merging(figures) ? figures.monthlyMerges : figures.monthlyContributions;

const bigClimb = level({
  id: 'big-climb',
  name: 'The big climb',
  objective: 'Find the peak month',
  about: 'your busiest month',
  reads: ['totalMergedMRs', 'monthlyMerges', 'monthlyContributions', 'pipelineMarathon'],
  has: (figures) => monthsOf(figures).some((count) => count > 0),
  idle: 'PK/OPEN',
  code: (figures) => {
    const months = monthsOf(figures);
    return `PK/${padded(months.indexOf(Math.max(...months)) + 1, 2)}`;
  },
  copy: (figures) =>
    merging(figures)
      ? bigClimbCopy(figures.monthlyMerges, CHANGES, figures.pipelineMarathon)
      : bigClimbCopy(figures.monthlyContributions, CONTRIBUTIONS),
  months: monthsOf,
  noun: (figures) => (merging(figures) ? undefined : CONTRIBUTIONS),
});

const villaged = ({
  uniqueCollaborators,
  topCollaborators,
}: Pick<StoryFigures, 'uniqueCollaborators' | 'topCollaborators'>): boolean =>
  uniqueCollaborators > 0 && totalExchanges(topCollaborators) > 0;

const stiltVillage = level({
  id: 'stilt-village',
  name: 'Stilt village',
  objective: 'Light the village',
  about: 'who you worked with most',
  reads: ['uniqueCollaborators', 'topCollaborators', 'mostDiscussed'],
  has: villaged,
  idle: 'RV/OPEN',
  code: ({ topCollaborators }) => `RV/${padded(totalExchanges(topCollaborators))}`,
  copy: (figures, { context }) =>
    stiltVillageCopy(figures, pageOn(context.instanceUrl, figures.topCollaborators[0]?.username)),
  objects: (figures, { context }) => {
    const { topCollaborators } = figures;
    if (!villaged(figures)) {
      const houses = { per: 1, count: UNCOUNTED.houses };
      return {
        objects: { houses, teammates: [], windows: { per: 1, counts: Array(houses.count).fill(0) } },
        bundles: [],
      };
    }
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
  reads: [...PROJECTS, 'uniqueCollaborators', 'issueCount', 'commentCount', 'contributionsBy', 'stillOpen'],
  has: (figures) => projectsOf(figures).rows.length > 0,
  idle: 'NET/OPEN',
  code: (figures) => `NET/${padded(projectsOf(figures).rows.length + figures.uniqueCollaborators)}`,
  copy: (figures, { context }) => {
    const { rows } = projectsOf(figures);
    const page = projectPage(context, rows[0]);
    return merging(figures)
      ? complexCopy(figures, page)
      : collaborationComplexCopy(rows.length, rows[0]?.name ?? null, figures, page);
  },
  place: (figures, _, { context }) => {
    const worked = projectsOf(figures);
    return {
      network: {
        towers: Math.max(0, worked.rows.length - 1),
        people: figures.uniqueCollaborators,
        named: towersOf(context, worked),
      },
    };
  },
  noun: measuredIn,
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
  about: (figures) => (merging(figures) ? 'how fast your changes merged' : 'the months you were active'),
  reads: ['totalMergedMRs', 'monthlyMerges', 'medianMergeHours', 'monthlyContributions'],
  has: (figures) => monthsOf(figures).some((count) => count > 0),
  idle: 'FLOW/OPEN',
  code: (figures) =>
    merging(figures)
      ? 'MAIN/HEAD'
      : `FLOW/${padded(figures.monthlyContributions.filter((count) => count > 0).length, 2)}`,
  copy: (figures) => (merging(figures) ? canalCopy(figures) : flowCopy(figures.monthlyContributions)),
  place: (figures) =>
    merging(figures)
      ? {
          canal: {
            branches: branchesOf(figures.totalMergedMRs),
            toasts: { each: noun('change merged', 'changes merged'), done: 'Merged to main' },
          },
        }
      : {
          canal: {
            branches: branchesOf(figures.monthlyContributions.reduce((sum, count) => sum + count, 0)),
            toasts: { each: noun('contribution poured in', 'contributions poured in'), done: 'Every pipe open' },
          },
        },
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
  has: ({ achievements }) => achievements.length > 0,
  copy: (figures) => achievementsCopy(figures),
  objects: ({ achievements }) => ({ objects: { frames: framesOf(achievements) }, bundles: [] }),
  place: ({ contributorLevelAwarded, contributorLevelHeld }) => ({
    workshop: {
      tier: contributorLevelAwarded,
      held: contributorLevelAwarded === null ? contributorLevelHeld : null,
    },
  }),
});

const PLACES: readonly LevelBuilder[] = [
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
];

const ROUTE: readonly LevelBuilder[] = [boot, firstCommit, ...PLACES, workshop, yourClass];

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

interface Placed {
  builder: LevelBuilder;
  figures: StoryFigures;
  context: StoryContext;
  sample?: true;
}

const numbered = (placed: readonly Placed[], archetype: Archetype, privateYear: boolean): StoryLevel[] => {
  const total = placed.length;
  return placed.map(({ builder, figures, context, sample }, index) => {
    const own = builder.build(figures, { context, archetype, privateYear, total });
    const built = sample ? inTheSampleVoice(own) : own;
    const hud = { number: index + 1, total, ...(sample && { sample: SAMPLE_YEAR }) };
    return { ...built, copy: levelCopyShown(built.copy), hud } as StoryLevel;
  });
};

export const storyLevels = (figures: StoryFigures, context: StoryContext, archetype: Archetype): StoryLevel[] =>
  numbered(
    ROUTE.map((builder) => ({ builder, figures, context })),
    archetype,
    false,
  );

export const privateYearLevels = (
  figures: StoryFigures,
  context: StoryContext,
  archetype: Archetype,
  facts: PrivateYearFacts,
  sample: SampleYear,
): StoryLevel[] =>
  numbered(
    [
      { builder: boot, figures, context },
      { builder: dayOne(facts), figures, context },
      ...PLACES.map((builder) => ({ builder, ...sample, sample: true as const })),
      figures.achievements.length > 0
        ? { builder: workshop, figures, context }
        : { builder: workshop, ...sample, sample: true as const },
      { builder: privateClass, figures, context },
    ],
    archetype,
    true,
  );
