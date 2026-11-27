import { type Archetype, archetype } from './archetype';
import { type EndCard, endCard, firstPicks, type StatKey } from './game/end/endCard';
import { privateYearCard, privateYearFacts } from './privateYear';
import { sampleYear } from './sampleYears';
import type { StoryFigures } from './storyFigures';
import { privateYearLevels, type StoryContext, type StoryLevel, storyLevels } from './storyLevels';

export type PlayedRoute = 'code' | 'collaboration';

export type Route = PlayedRoute | 'private';

export type Journey = Route;

export interface RunPlan {
  journey: Journey;
  route: Route;
  journeys: readonly Journey[];
  context: StoryContext;
  archetype: Archetype;
  levels: StoryLevel[];
  card: EndCard;
  picks: readonly StatKey[];
}

export const JOURNEY_NAMES: Record<PlayedRoute, string> = {
  code: 'Code route',
  collaboration: 'Collaboration route',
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
  if (isPrivate(figures)) return ['private'];
  return collaborationsOf(figures) > 0 ? ['code', 'collaboration'] : ['code'];
};

export const onRoute = (
  route: Route,
  figures: StoryFigures,
  context: StoryContext,
  reading: Archetype,
): Pick<RunPlan, 'context' | 'levels' | 'card' | 'picks'> => {
  const card = endCard(figures, reading, context.reader.username, context.gitlabYear, reading.readOn);
  if (route === 'private') {
    const facts = privateYearFacts(figures, context);
    const sample = sampleYear(context);
    return {
      context: sample.context,
      levels: privateYearLevels(figures, context, reading, facts, sample),
      card: privateYearCard(card, facts),
      picks: [],
    };
  }
  return {
    context,
    levels: storyLevels(figures, context, reading, route),
    card,
    picks: firstPicks(card, reading.readOn),
  };
};

export const runPlan = (figures: StoryFigures, context: StoryContext, asked?: Journey): RunPlan => {
  const offered = journeysOf(figures);
  const [own = 'code'] = offered;
  const journey = asked && offered.includes(asked) ? asked : own;
  const reading = archetype(figures, leansTowards(figures));
  return {
    journey,
    route: journey,
    journeys: offered.filter((each) => each !== journey),
    archetype: reading,
    ...onRoute(journey, figures, context, reading),
  };
};

export const routePlans = (figures: StoryFigures, context: StoryContext): RunPlan[] => {
  const plan = runPlan(figures, context);
  return [plan, ...plan.journeys.map((route) => runPlan(figures, context, route))];
};
