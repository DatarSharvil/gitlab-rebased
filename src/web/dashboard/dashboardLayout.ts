import { type Achievement, type AwardSources, achievementsOf, awardsOfTheYear } from '../figures/achievements';
import type { ShareCardSources } from '../figures/shareCard';
import type { ArchetypeKey } from '../index/archetype';
import { archetypePanel } from '../index/archetypeCopy';
import type { CardFact } from '../index/game/end/endCard';
import { privateYearFacts } from '../index/privateYear';
import { runPlan } from '../index/runPlan';
import { storyFigures } from '../index/storyFigures';
import { storyYear } from '../index/storyYear';
import { itemised } from '../projections/population';

export type DashboardSection = 'activity' | 'mergeRequests' | 'issues' | 'code' | 'people' | 'archetypes' | 'yourYear';

export const PANEL_PAIR = 'gl-grid gl-grid-cols-1 gl-gap-x-7 gl-gap-y-9 lg:gl-grid-cols-2';

export const DASHBOARD_HEADLINE = 'game-display gl-mb-9 gl-text-strong';

const SECTIONS: readonly DashboardSection[] = ['activity', 'mergeRequests', 'issues', 'code', 'people', 'archetypes'];

const LABELS: Record<DashboardSection, string> = {
  activity: 'Activity',
  mergeRequests: 'Merge requests',
  issues: 'Issues and epics',
  code: 'Code',
  people: 'People',
  archetypes: 'All six archetypes',
  yourYear: 'Your year',
};

export const sectionHeading = (section: DashboardSection, index: number) => ({
  eyebrow: `${String(index + 1).padStart(2, '0')} · ${LABELS[section]}`,
  title: LABELS[section],
});

export type DashboardArchetypes = ReturnType<typeof archetypePanel> & { yours: ArchetypeKey };

export interface YourYear {
  joinedOn: string;
  ordinal: string;
  facts: readonly CardFact[];
  award: Achievement | null;
}

export interface DashboardLayout {
  sections: readonly DashboardSection[];
  yourYear: YourYear | null;
  archetypes: DashboardArchetypes;
}

export type DashboardLayoutSources = ShareCardSources & { achievements?: AwardSources };

export const dashboardLayout = (
  { userInfo, capabilities, story, achievements }: DashboardLayoutSources,
  year: string,
): DashboardLayout => {
  const sources = { ...story, username: userInfo.username, joinedAt: userInfo.joinedAt };
  const figures = storyFigures(storyYear(sources, year, capabilities));
  const context = { reader: userInfo, gitlabYear: year };
  const { route, card, archetype } = runPlan(figures, context);
  const archetypes = { ...archetypePanel(figures, archetype.readOn), yours: archetype.key };
  if (route !== 'private') return { sections: SECTIONS, yourYear: null, archetypes };

  const { joined, yearOnGitLab, award } = privateYearFacts(figures, context);
  const awarded = achievements ? achievementsOf(itemised(awardsOfTheYear(achievements, year))) : [];
  return {
    sections: ['yourYear'],
    archetypes,
    yourYear: {
      joinedOn: joined.on,
      ordinal: yearOnGitLab.ordinal,
      facts: card.facts ?? [],
      award: awarded.find(({ name }) => name === award) ?? null,
    },
  };
};
