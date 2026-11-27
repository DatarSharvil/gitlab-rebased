import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h, onMounted, type VNode } from 'vue';
import { PAGE_CONTAINER } from '../components/pageContainer';
import ArchetypeTiles from '../components/readerCard/ArchetypeTiles.vue';
import RebasedDashboardHero from '../components/rebased/RebasedDashboardHero.vue';
import { ACHIEVEMENT_YEAR, AWARDS, ON_GITLAB_COM } from '../figures/achievementFixtures';
import type { AwardSources } from '../figures/achievements';
import { FIXTURE_YEAR, READ_ON, ROUTE_CASES, type StoryFixture } from '../index/figureFixtures';
import { dashboardData } from '../projections/dashboardSources';
import { DASHBOARD_REPORT, DASHBOARD_YEAR } from '../testing/dashboardReport';
import ContributionHeatmap from './activity/ContributionHeatmap.vue';
import MonthlyMomentum from './activity/MonthlyMomentum.vue';
import ProductivityStreak from './activity/ProductivityStreak.vue';
import TimePatterns from './activity/TimePatterns.vue';
import WeekdayHeatmap from './activity/WeekdayHeatmap.vue';
import GitLabCIStats from './code/GitLabCIStats.vue';
import GitLabDiffAnalytics from './code/GitLabDiffAnalytics.vue';
import { type DashboardSection, dashboardLayout, PANEL_PAIR } from './dashboardLayout';
import { GATE_BACKDROP, paintGateBackdrop } from './gateBackdrop';
import LiveEmblem from './LiveEmblem.vue';
import './gateBackdrop.css';
import IssueEpicStats from './issues/IssueEpicStats.vue';
import MergeRequestStats from './mergeRequests/MergeRequestStats.vue';
import ReviewSpeedGauge from './mergeRequests/ReviewSpeedGauge.vue';
import PrivateYearPanel from './PrivateYearPanel.vue';
import GitLabAchievements from './people/GitLabAchievements.vue';
import GitLabMRCollaborators from './people/GitLabMRCollaborators.vue';
import GitLabSocialNetwork from './people/GitLabSocialNetwork.vue';
import SectionShell from './SectionShell.vue';

const meta = {
  title: 'Dashboard',
  globals: { theme: 'dark' },
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

const theAchievementsCard = (awards: AwardSources | undefined) => () => ({
  setup: () => () =>
    h('div', { class: `gl-min-h-screen gl-py-11 ${PAGE_CONTAINER}` }, [
      h(GitLabAchievements, { awards, gitlabYear: ACHIEVEMENT_YEAR, instanceUrl: ON_GITLAB_COM }),
    ]),
});

export const Achievements: Story = { render: theAchievementsCard(AWARDS.contributor) };

export const AchievementsNotAvailable: Story = { render: theAchievementsCard(undefined) };

type DashboardData = ReturnType<typeof dashboardData>;

const grid = (children: VNode[]) => h('div', { class: PANEL_PAIR }, children);

const dashboardOf = (data: DashboardData, gitlabYear: string) => () => ({
  setup: () => {
    const { userInfo, capabilities, story, achievements } = data;
    const owner = { currentUser: userInfo.username, instanceUrl: ON_GITLAB_COM, capabilities };
    const { sections: order, yourYear, archetypes } = dashboardLayout(data, gitlabYear);
    const sections: Record<DashboardSection, () => VNode[]> = {
      yourYear: () => (yourYear ? [h(PrivateYearPanel, { userInfo, yourYear, gitlabYear })] : []),
      activity: () => [
        h(ContributionHeatmap, { capabilities, ...data.activity, gitlabYear }),
        grid([
          h(ProductivityStreak, { ...data.activity, gitlabYear, lastUpdated: READ_ON.toISOString() }),
          h(TimePatterns, { ...data.activity, gitlabYear }),
          h(WeekdayHeatmap, { ...data.activity, gitlabYear }),
          h(MonthlyMomentum, { ...data.activity, gitlabYear }),
        ]),
      ],
      mergeRequests: () => [
        h(MergeRequestStats, { ...data.mergeRequestStats, capabilities }),
        h(ReviewSpeedGauge, data.mergeSpeed),
      ],
      issues: () => [h(IssueEpicStats, { ...data.issueEpicStats, capabilities })],
      code: () => [grid([h(GitLabCIStats, data.ci), h(GitLabDiffAnalytics, { ...data.diffs, capabilities })])],
      people: () => [
        grid([
          h(GitLabSocialNetwork, { ...owner, ...data.network }),
          h(GitLabMRCollaborators, { ...owner, ...data.collaborators }),
        ]),
        h(GitLabAchievements, { awards: achievements, gitlabYear, instanceUrl: ON_GITLAB_COM }),
      ],
      archetypes: () => [h(ArchetypeTiles, archetypes)],
    };
    onMounted(() => paintGateBackdrop(document.getElementById(GATE_BACKDROP)));
    return () =>
      h('div', { class: 'gl-relative gl-isolate bg-page' }, [
        h('div', { id: GATE_BACKDROP, 'aria-hidden': 'true' }),
        h('div', { class: `gl-min-h-screen gl-pb-11 ${PAGE_CONTAINER}` }, [
          h(
            RebasedDashboardHero,
            { userInfo, capabilities, story, gitlabYear, asOf: READ_ON },
            { emblem: () => h(LiveEmblem, { archetype: archetypes.yours }) },
          ),
          ...order.map((section, index) => h(SectionShell, { section, index }, () => sections[section]())),
        ]),
      ]);
  },
});

const WHOLE_YEAR = dashboardData(DASHBOARD_REPORT);

export const InDarkMode: Story = { render: dashboardOf(WHOLE_YEAR, DASHBOARD_YEAR) };

export const InLightMode: Story = { globals: { theme: 'light' }, render: dashboardOf(WHOLE_YEAR, DASHBOARD_YEAR) };

export const MergeRequestsWithoutDiffStats: Story = {
  render: () => ({
    setup: () => () =>
      h('div', { class: `gl-min-h-screen gl-py-11 ${PAGE_CONTAINER}` }, [
        h(MergeRequestStats, {
          ...WHOLE_YEAR.mergeRequestStats,
          capabilities: { ...WHOLE_YEAR.capabilities, diffStats: false },
        }),
      ]),
  }),
};

export const MergeSpeed: Story = {
  render: () => ({
    setup: () => () =>
      h('div', { class: `gl-min-h-screen gl-py-11 ${PAGE_CONTAINER}` }, [h(ReviewSpeedGauge, WHOLE_YEAR.mergeSpeed)]),
  }),
};

const awardsOf = ({ sources }: StoryFixture): AwardSources => ({
  publicAwards: (sources.awards?.publicAwards ?? []).map((award) => ({ ...award, description: null, avatarUrl: null })),
  privateAwards: sources.awards?.privateAwards ?? [],
});

const privateYearOf = (fixture: StoryFixture) =>
  dashboardOf(
    { ...WHOLE_YEAR, userInfo: fixture.subject, story: fixture.sources, achievements: awardsOf(fixture) },
    FIXTURE_YEAR,
  );

export const PrivateYear: Story = { render: privateYearOf(ROUTE_CASES.private) };

export const PrivateYearInLightMode: Story = {
  globals: { theme: 'light' },
  render: privateYearOf(ROUTE_CASES.private),
};

export const PrivateYearAwarded: Story = { render: privateYearOf(ROUTE_CASES.privateAwarded) };
