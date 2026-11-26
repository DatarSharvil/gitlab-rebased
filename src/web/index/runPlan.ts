import { type Archetype, archetype } from './archetype';
import { type EndCard, endCard, firstPicks, type StatKey } from './game/end/endCard';
import { privateYearCard, privateYearFacts } from './privateYear';
import { SAMPLE_NAMES, sampleYear, sampleYearCard } from './sampleYears';
import type { StoryFigures } from './storyFigures';
import { privateYearLevels, type StoryContext, type StoryLevel, storyLevels } from './storyLevels';

export type PlayedRoute = 'code' | 'collaboration';

export type Route = PlayedRoute | 'private';

export type Journey = Route | `sample-${PlayedRoute}`;

export interface RunPlan {
  journey: Journey;
  route: Route;
  sample: PlayedRoute | null;
  journeys: readonly Journey[];
  figures: StoryFigures;
  context: StoryContext;
  archetype: Archetype;
  levels: StoryLevel[];
  card: EndCard;
  picks: readonly StatKey[];
}

export const JOURNEY_NAMES: Record<Exclude<Journey, 'private'>, string> = {
  code: 'Code route',
  collaboration: 'Collaboration route',
  'sample-code': SAMPLE_NAMES.code,
  'sample-collaboration': SAMPLE_NAMES.collaboration,
};

const COLLABORATIONS_PER_MERGE = 40;

const collaborationsOf = ({ contributionsBy: by }: StoryFigures): number =>
  (by.commented ?? 0) + (by.approved ?? 0) + (by.issueOpened ?? 0) + (by.issueClosed ?? 0) + (by.design ?? 0);

const isPrivate = (figures: StoryFigures): boolean => figures.totalMergedMRs === 0 && figures.contributions === 0;

const leansTowards = (figures: StoryFigures): PlayedRoute =>
  isPrivate(figures) || collaborationsOf(figures) > COLLABORATIONS_PER_MERGE * figures.totalMergedMRs
    ? 'collaboration'
    : 'code';

const journeysOf = (figures: StoryFigures): readonly Journey[] => {
  if (isPrivate(figures)) return ['private', 'sample-code', 'sample-collaboration'];
  return collaborationsOf(figures) > 0 ? ['code', 'collaboration'] : ['code'];
};

const SAMPLES: Record<`sample-${PlayedRoute}`, PlayedRoute> = {
  'sample-code': 'code',
  'sample-collaboration': 'collaboration',
};

export const onRoute = (
  route: Route,
  figures: StoryFigures,
  context: StoryContext,
  reading: Archetype,
): Pick<RunPlan, 'levels' | 'card' | 'picks'> => {
  const card = endCard(figures, reading, context.reader.username, context.gitlabYear, reading.readOn);
  if (route === 'private') {
    const facts = privateYearFacts(figures, context);
    return {
      levels: privateYearLevels(figures, context, reading, facts),
      card: privateYearCard(card, facts),
      picks: [],
    };
  }
  return {
    levels: storyLevels(figures, context, reading, route),
    card: context.sample ? sampleYearCard(card, context.sample) : card,
    picks: firstPicks(card, reading.readOn),
  };
};

const played = (
  journey: Journey,
  figures: StoryFigures,
  context: StoryContext,
): Pick<RunPlan, 'route' | 'sample' | 'figures' | 'context'> => {
  if (journey !== 'sample-code' && journey !== 'sample-collaboration')
    return { route: journey, sample: null, figures, context };
  const sample = SAMPLES[journey];
  return { route: sample, sample, ...sampleYear(sample, context) };
};

export const runPlan = (figures: StoryFigures, context: StoryContext, asked?: Journey): RunPlan => {
  const offered = journeysOf(figures);
  const [own = 'code'] = offered;
  const journey = asked && offered.includes(asked) ? asked : own;
  const year = played(journey, figures, context);
  const reading = archetype(year.figures, leansTowards(year.figures));
  return {
    journey,
    ...year,
    journeys: offered.filter((each) => each !== journey),
    archetype: reading,
    ...onRoute(year.route, year.figures, year.context, reading),
  };
};

export const routePlans = (figures: StoryFigures, context: StoryContext): RunPlan[] => {
  const plan = runPlan(figures, context);
  const routes = plan.journeys.filter((each) => each === 'code' || each === 'collaboration');
  return [plan, ...routes.map((route) => runPlan(figures, context, route))];
};
