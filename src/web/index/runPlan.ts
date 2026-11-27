import { type Archetype, archetype } from './archetype';
import { type EndCard, endCard, firstPicks, type StatKey } from './game/end/endCard';
import { privateYearCard, privateYearFacts } from './privateYear';
import { sampleYear } from './sampleYears';
import type { StoryFigures } from './storyFigures';
import { privateYearLevels, type StoryContext, type StoryLevel, storyLevels } from './storyLevels';

export type PlayedRoute = 'code' | 'collaboration';

export interface RunPlan {
  privateYear: boolean;
  context: StoryContext;
  archetype: Archetype;
  levels: StoryLevel[];
  card: EndCard;
  picks: readonly StatKey[];
}

const COLLABORATIONS_PER_MERGE = 40;

const collaborationsOf = ({ contributionsBy: by }: StoryFigures): number =>
  (by.commented ?? 0) + (by.approved ?? 0) + (by.issueOpened ?? 0) + (by.issueClosed ?? 0) + (by.design ?? 0);

const isPrivate = (figures: StoryFigures): boolean => figures.totalMergedMRs === 0 && figures.contributions === 0;

const leansTowards = (figures: StoryFigures): PlayedRoute =>
  isPrivate(figures) || collaborationsOf(figures) > COLLABORATIONS_PER_MERGE * figures.totalMergedMRs
    ? 'collaboration'
    : 'code';

export const runPlan = (figures: StoryFigures, context: StoryContext): RunPlan => {
  const reading = archetype(figures, leansTowards(figures));
  const card = endCard(figures, reading, context.reader.username, context.gitlabYear, reading.readOn);
  if (isPrivate(figures)) {
    const facts = privateYearFacts(figures, context);
    const sample = sampleYear(context);
    return {
      privateYear: true,
      context: sample.context,
      archetype: reading,
      levels: privateYearLevels(figures, context, reading, facts, sample),
      card: privateYearCard(card, facts),
      picks: [],
    };
  }
  return {
    privateYear: false,
    context,
    archetype: reading,
    levels: storyLevels(figures, context, reading),
    card,
    picks: firstPicks(card, reading.readOn),
  };
};
