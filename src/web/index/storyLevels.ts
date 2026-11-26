import type { PublishedData } from '~/cli/published_files';
import { dayPartOf } from '../figures/activity';
import { ARCHETYPE_READS, type Archetype, type ArchetypeKey, archetype } from './archetype';
import {
  achievementsCopy,
  BUSIEST_SPAN,
  beaconsCopy,
  bigClimbCopy,
  boardwalkCopy,
  bootCopy,
  busiestSpanOf,
  campCopy,
  canalCopy,
  complexCopy,
  dayOfYear,
  duoBayCopy,
  firstCommitCopy,
  firstLightCopy,
  firstLightVisitorArrival,
  glowWaterCopy,
  type LevelCopy,
  STREAK_NAMED,
  stiltVillageCopy,
  totalExchanges,
  yourClassCopy,
} from './levelCopy';
import { type Bundle, beaconsOf, framesOf, type LevelObjects, objectsOf } from './levelObjects';
import { inWords, type LevelCopyText, type Phrase, plural } from './phrases';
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
  hud: { number: number; total: number };
  copy: LevelCopy;
  visitorCopy?: LevelCopy;
  objects?: LevelObjects;
  hours?: Hours;
  stone?: string;
  months?: readonly number[];
  sign?: string;
  place?: LevelPlace;
  closest?: Closest;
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
  glow?: { buds: GlowBud[] };
  network?: { towers: number; people: number };
  canal?: { branches: number[] };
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
  project: StoryFigures['projectMerges'][number] | undefined,
): string | undefined => (project?.name ? pageOn(instanceUrl, project.path) : undefined);

export type StoryLevel = LevelBase &
  ({ id: Exclude<LevelId, 'your-class'> } | { id: 'your-class'; archetype: Archetype | null });

interface RunInfo {
  context: StoryContext;
  total: number;
}

interface LevelSpec<K extends keyof StoryFigures> {
  id: Exclude<LevelId, 'your-class'>;
  name: string;
  objective: string;
  reads: readonly K[];
  shown?: (figures: Pick<StoryFigures, K>) => boolean;
  code?: (figures: Pick<StoryFigures, K>) => string;
  copy: (figures: Pick<StoryFigures, K>, run: RunInfo) => LevelCopy;
  visitorCopy?: (figures: Pick<StoryFigures, K>, copy: LevelCopy) => LevelCopy;
  objects?: (figures: Pick<StoryFigures, K>) => Counted;
  hours?: (figures: Pick<StoryFigures, K>) => Hours;
  stone?: (figures: Pick<StoryFigures, K>) => string;
  months?: (figures: Pick<StoryFigures, K>) => readonly number[];
  sign?: (figures: Pick<StoryFigures, K>) => string;
  place?: (figures: Pick<StoryFigures, K>, objects: LevelObjects | undefined) => LevelPlace;
  closest?: (figures: Pick<StoryFigures, K>) => Closest | undefined;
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
    const counted = spec.objects?.(own);
    const copy = spec.copy(own, run);
    const place = spec.place?.(own, counted?.objects);
    return {
      id: spec.id,
      name: spec.name,
      objective: spec.objective,
      ...(spec.code && { code: spec.code(own) }),
      copy: counted ? bundled(copy, counted) : copy,
      ...(spec.visitorCopy && { visitorCopy: spec.visitorCopy(own, copy) }),
      ...(counted && { objects: counted.objects }),
      ...(spec.hours && { hours: spec.hours(own) }),
      ...(spec.stone && { stone: spec.stone(own) }),
      ...(spec.months && { months: spec.months(own) }),
      ...(spec.sign && { sign: spec.sign(own) }),
      ...(place && { place }),
      ...(spec.closest?.(own) && { closest: spec.closest(own) }),
    };
  },
});

const monthLinesOf = (monthlyMerges: readonly number[], { per, count }: Bundle): number[] => {
  let merged = 0;
  const lines = monthlyMerges.map((month) => {
    merged += month;
    return Math.ceil(merged / per);
  });
  return [...new Set(lines)].filter((line) => line > 0 && line < count);
};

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
    copy: (_, { context, total }) =>
      bootCopy(
        context.reader.username,
        context.gitlabYear,
        total,
        pageOn(context.instanceUrl, context.reader.username),
      ),
  }),
  level({
    id: 'first-commit',
    name: 'First commit',
    objective: 'Trace the first signal',
    reads: ['firstMergedOn', 'firstMergedTitle', 'firstMergedUrl', 'totalMergedMRs'],
    shown: ({ firstMergedOn, totalMergedMRs }) => firstMergedOn !== null && totalMergedMRs > 0,
    code: ({ firstMergedOn }) => `EVT/DAY-${padded(firstMergedOn ? dayOfYear(firstMergedOn) : 0)}`,
    copy: ({ firstMergedOn, firstMergedTitle, firstMergedUrl }) =>
      firstCommitCopy(firstMergedOn ?? '', firstMergedTitle, firstMergedUrl ?? undefined),
    stone: ({ firstMergedOn }) => (firstMergedOn ?? '').slice(5).replace('-', '/'),
  }),
  level({
    id: 'boardwalk',
    name: 'Boardwalk',
    objective: 'Lay the boardwalk',
    reads: ['totalMergedMRs', 'monthlyMerges', 'longestRoad'],
    shown: ({ totalMergedMRs }) => totalMergedMRs > 0,
    code: ({ totalMergedMRs }) => `MR/${padded(totalMergedMRs)}`,
    copy: ({ totalMergedMRs, longestRoad }) => boardwalkCopy(totalMergedMRs, longestRoad),
    objects: ({ totalMergedMRs, monthlyMerges }) => {
      const planks = objectsOf('plank', totalMergedMRs);
      return {
        objects: { planks: { ...planks, monthLines: monthLinesOf(monthlyMerges, planks) } },
        bundles: [{ per: planks.per, object: 'plank' }],
        unit: plural(totalMergedMRs, 'change'),
      };
    },
  }),
  level({
    id: 'glow-water',
    name: 'Glow water',
    objective: 'Light the glow water',
    reads: ['contributions', 'activeDays', 'longestStreak', 'dailyContributions'],
    shown: ({ contributions, activeDays }) => contributions > 0 && activeDays > 0,
    code: ({ contributions }) => `CTB/${padded(contributions)}`,
    copy: (figures) => glowWaterCopy(figures, objectsOf('light', figures.activeDays).per),
    objects: ({ activeDays }) => {
      const lights = objectsOf('light', activeDays);
      return { objects: { lights }, bundles: [{ per: lights.per, object: 'light' }], unit: plural(activeDays, 'day') };
    },
    place: (figures, objects) => ({ glow: { buds: glowBuds(figures, objects?.lights ?? { per: 1, count: 0 }) } }),
  }),
  level({
    id: 'first-light',
    name: 'First light',
    objective: 'Read the clock',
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
  }),
  level({
    id: 'duo-bay',
    name: 'Duo bay',
    objective: 'Watch Duo work',
    reads: ['duoReviewedMRs'],
    shown: ({ duoReviewedMRs }) => duoReviewedMRs >= 1,
    code: ({ duoReviewedMRs }) => `DUO/${padded(duoReviewedMRs)}`,
    copy: ({ duoReviewedMRs }) => duoBayCopy(duoReviewedMRs),
    objects: ({ duoReviewedMRs }) => {
      const letters = objectsOf('letter', duoReviewedMRs);
      return { objects: { letters }, bundles: [{ per: letters.per, object: 'letter' }] };
    },
  }),
  level({
    id: 'stilt-village',
    name: 'Stilt village',
    objective: 'Light the village',
    reads: ['uniqueCollaborators', 'topCollaborators', 'mostDiscussed'],
    shown: ({ uniqueCollaborators, topCollaborators }) =>
      uniqueCollaborators > 0 && totalExchanges(topCollaborators) > 0,
    code: ({ topCollaborators }) => `RV/${padded(totalExchanges(topCollaborators))}`,
    copy: (figures, { context }) =>
      stiltVillageCopy(figures, pageOn(context.instanceUrl, figures.topCollaborators[0]?.username)),
    objects: ({ topCollaborators }) => {
      const houses = objectsOf('house', topCollaborators.length);
      const lit = Array.from({ length: houses.count }, (_, i) =>
        totalExchanges(topCollaborators.slice(i * houses.per, (i + 1) * houses.per)),
      );
      const { per } = objectsOf('window', Math.max(0, ...lit));
      return {
        objects: { houses, windows: { per, counts: lit.map((exchanges) => Math.ceil(exchanges / per)) } },
        bundles: [
          { per, object: 'window' },
          { per: houses.per, object: 'house', each: 'teammate' },
        ],
      };
    },
    closest: ({ topCollaborators: [top] }) => top && { username: top.username, exchanges: top.exchanges },
  }),
  level({
    id: 'camp',
    name: 'Camp',
    objective: 'Make camp',
    reads: ['projectMerges', 'totalMergedMRs'],
    shown: ({ projectMerges, totalMergedMRs }) => (projectMerges[0]?.merged ?? 0) > 0 && totalMergedMRs > 0,
    code: ({ projectMerges }) => `BASE/${padded(projectMerges[0]?.merged ?? 0)}`,
    copy: (figures, { context }) => campCopy(figures, projectPage(context, figures.projectMerges[0])),
    objects: ({ projectMerges, totalMergedMRs }) => {
      const blocks = objectsOf('block', totalMergedMRs);
      const lit = Math.ceil((projectMerges[0]?.merged ?? 0) / blocks.per);
      return { objects: { blocks: { ...blocks, lit } }, bundles: [{ per: blocks.per, object: 'block' }] };
    },
    sign: ({ projectMerges }) => projectMerges[0]?.name ?? '',
  }),
  level({
    id: 'beacons',
    name: 'Beacons',
    objective: 'Light the beacons',
    reads: ['projectMerges'],
    shown: ({ projectMerges }) => projectMerges.length > 1,
    code: ({ projectMerges }) => `PRJ/${padded(projectMerges.length - 1)}`,
    copy: ({ projectMerges }, { context }) =>
      beaconsCopy(
        projectMerges.slice(1),
        objectsOf('pillar', projectMerges.length - 1).per > 1 ? undefined : projectPage(context, projectMerges[1]),
      ),
    objects: ({ projectMerges }) => {
      const pillars = objectsOf('pillar', projectMerges.length - 1);
      return {
        objects: { pillars, beacons: beaconsOf(projectMerges.slice(1), pillars.per) },
        bundles: [{ per: pillars.per, object: 'beacon' }],
        unit: plural(projectMerges.length - 1, 'project'),
      };
    },
  }),
  level({
    id: 'big-climb',
    name: 'The big climb',
    objective: 'Find the peak month',
    reads: ['monthlyMerges', 'pipelineMarathon'],
    shown: ({ monthlyMerges }) => monthlyMerges.some((merged) => merged > 0),
    code: ({ monthlyMerges }) => `PK/${padded(monthlyMerges.indexOf(Math.max(...monthlyMerges)) + 1, 2)}`,
    copy: ({ monthlyMerges, pipelineMarathon }) => bigClimbCopy(monthlyMerges, pipelineMarathon),
    months: ({ monthlyMerges }) => monthlyMerges,
  }),
  level({
    id: 'complex',
    name: 'The complex',
    objective: 'Light the network',
    reads: ['projectMerges', 'uniqueCollaborators', 'issueCount', 'commentCount', 'stillOpen'],
    shown: ({ projectMerges }) => projectMerges.length > 0,
    code: ({ projectMerges, uniqueCollaborators }) => `NET/${padded(projectMerges.length + uniqueCollaborators)}`,
    copy: (figures, { context }) => complexCopy(figures, projectPage(context, figures.projectMerges[0])),
    place: ({ projectMerges, uniqueCollaborators }) => ({
      network: { towers: projectMerges.length - 1, people: uniqueCollaborators },
    }),
  }),
  level({
    id: 'canal',
    name: 'The canal',
    objective: 'Open the pipes',
    reads: ['monthlyMerges', 'medianMergeHours', 'totalMergedMRs'],
    shown: ({ monthlyMerges }) => monthlyMerges.some((merged) => merged > 0),
    code: () => 'MAIN/HEAD',
    copy: canalCopy,
    place: ({ totalMergedMRs }) => ({
      canal: {
        branches: Array.from(
          { length: CANAL_BRANCHES },
          (_, i) =>
            Math.floor((totalMergedMRs * (i + 1)) / CANAL_BRANCHES) - Math.floor((totalMergedMRs * i) / CANAL_BRANCHES),
        ),
      },
    }),
  }),
  level({
    id: 'achievements',
    name: 'The workshop',
    objective: 'Light the reactors',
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
  }),
  yourClass,
];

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

export const storyLevels = (figures: StoryFigures, context: StoryContext): StoryLevel[] => {
  const shown = LEVELS.filter((builder) => builder.shown(figures));
  const total = shown.length;
  return shown.map((builder, index) => {
    const built = builder.build(figures, { context, total });
    return { ...built, copy: levelCopyShown(built.copy), hud: { number: index + 1, total } } as StoryLevel;
  });
};
