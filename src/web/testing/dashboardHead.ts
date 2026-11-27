import { h } from 'vue';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { PAGE_CONTAINER } from '../components/pageContainer';
import ContributionHeatmap from '../dashboard/activity/ContributionHeatmap.vue';
import MonthlyMomentum from '../dashboard/activity/MonthlyMomentum.vue';
import ProductivityStreak from '../dashboard/activity/ProductivityStreak.vue';
import TimePatterns from '../dashboard/activity/TimePatterns.vue';
import WeekdayHeatmap from '../dashboard/activity/WeekdayHeatmap.vue';
import { PANEL_PAIR } from '../dashboard/dashboardLayout';
import SectionShell from '../dashboard/SectionShell.vue';
import type { ActivitySources } from '../figures/activity';

const YEAR = '2026';

const DAYS = Array.from({ length: 300 }, (_, day) => new Date(Date.UTC(2026, 0, 1 + day)));

const ACTIVITY: ActivitySources = {
  authoredMergeRequests: { publicMergeRequests: [], privateMergeRequests: [] },
  reviewedMergeRequests: { publicMergeRequests: [], privateMergeRequests: [] },
  issues: { publicIssues: [], privateIssues: [] },
  contributions: {
    publicContributions: DAYS.flatMap((date, day) =>
      Array.from({ length: (day * 7) % 5 }, (_, hour) => ({
        createdAt: new Date(date.getTime() + (9 + ((day + hour * 3) % 10)) * 3_600_000).toISOString(),
        action: 'pushed' as const,
      })),
    ),
    privateContributions: [],
  },
};

export const DashboardHead = () =>
  h('div', { class: `gl-min-h-screen gl-pt-11 ${PAGE_CONTAINER}` }, [
    h(SectionShell, { section: 'activity', index: 0 }, () => [
      h(ContributionHeatmap, { ...ACTIVITY, gitlabYear: YEAR, capabilities: EVERY_CAPABILITY }),
      h('div', { class: PANEL_PAIR }, [
        h(ProductivityStreak, { ...ACTIVITY, gitlabYear: YEAR, lastUpdated: '2026-10-27T00:00:00Z' }),
        h(TimePatterns, { ...ACTIVITY, gitlabYear: YEAR }),
        h(WeekdayHeatmap, { ...ACTIVITY, gitlabYear: YEAR }),
        h(MonthlyMomentum, { ...ACTIVITY, gitlabYear: YEAR }),
      ]),
    ]),
  ]);
