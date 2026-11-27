import { type Achievement, type AwardSources, achievementsOf, awardsOfTheYear } from '../figures/achievements';
import type { ShareCardSources } from '../figures/shareCard';
import type { CardFact } from '../index/game/end/endCard';
import { privateYearFacts } from '../index/privateYear';
import { runPlan } from '../index/runPlan';
import { storyFigures } from '../index/storyFigures';
import { storyYear } from '../index/storyYear';
import { itemised } from '../projections/population';

export type DashboardSection = 'activity' | 'mergeRequests' | 'issues' | 'code' | 'people' | 'yourYear';

export const DASHBOARD_HEADLINE = 'view-title gl-text-strong';

const SECTIONS: readonly DashboardSection[] = ['activity', 'mergeRequests', 'issues', 'code', 'people'];

export interface YourYear {
  joinedOn: string;
  ordinal: string;
  facts: readonly CardFact[];
  award: Achievement | null;
}

export interface DashboardLayout {
  sections: readonly DashboardSection[];
  yourYear: YourYear | null;
}

export type DashboardLayoutSources = ShareCardSources & { achievements?: AwardSources };

export const dashboardLayout = (
  { userInfo, capabilities, story, achievements }: DashboardLayoutSources,
  year: string,
): DashboardLayout => {
  const sources = { ...story, username: userInfo.username, joinedAt: userInfo.joinedAt };
  const figures = storyFigures(storyYear(sources, year, capabilities));
  const context = { reader: userInfo, gitlabYear: year };
  const { route, card } = runPlan(figures, context);
  if (route !== 'private') return { sections: SECTIONS, yourYear: null };

  const { joined, yearOnGitLab, award } = privateYearFacts(figures, context);
  const awarded = achievements ? achievementsOf(itemised(awardsOfTheYear(achievements, year))) : [];
  return {
    sections: ['yourYear'],
    yourYear: {
      joinedOn: joined.on,
      ordinal: yearOnGitLab.ordinal,
      facts: card.facts ?? [],
      award: awarded.find(({ name }) => name === award) ?? null,
    },
  };
};
