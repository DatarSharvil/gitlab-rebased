import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h, type VNode } from 'vue';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { PAGE_CONTAINER } from '../components/pageContainer';
import RebasedDashboardHero from '../components/rebased/RebasedDashboardHero.vue';
import { ACHIEVEMENT_YEAR, AWARDS, ON_GITLAB_COM } from '../figures/achievementFixtures';
import type { AwardSources } from '../figures/achievements';
import { FIXTURE_YEAR, READ_ON, ROUTE_CASES, type StoryFixture } from '../index/figureFixtures';
import { DashboardHead } from '../testing/dashboardHead';
import ContributionHeatmap from './activity/ContributionHeatmap.vue';
import MonthlyMomentum from './activity/MonthlyMomentum.vue';
import ProductivityStreak from './activity/ProductivityStreak.vue';
import TimePatterns from './activity/TimePatterns.vue';
import WeekdayHeatmap from './activity/WeekdayHeatmap.vue';
import GitLabCIStats from './code/GitLabCIStats.vue';
import GitLabDiffAnalytics from './code/GitLabDiffAnalytics.vue';
import { type DashboardSection, dashboardLayout } from './dashboardLayout';
import IssueEpicStats from './issues/IssueEpicStats.vue';
import MergeRequestStats from './mergeRequests/MergeRequestStats.vue';
import ReviewSpeedGauge from './mergeRequests/ReviewSpeedGauge.vue';
import PrivateYearPanel from './PrivateYearPanel.vue';
import GitLabAchievements from './people/GitLabAchievements.vue';
import GitLabMRCollaborators from './people/GitLabMRCollaborators.vue';
import GitLabSocialNetwork from './people/GitLabSocialNetwork.vue';

const meta = {
  title: 'Dashboard',
  globals: { theme: 'dark' },
  parameters: { layout: 'fullscreen' },
  render: () => ({ setup: () => DashboardHead }),
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const InDarkMode: Story = {};

const theAchievementsCard = (awards: AwardSources | undefined) => () => ({
  setup: () => () =>
    h('div', { class: `gl-min-h-screen gl-py-11 ${PAGE_CONTAINER}` }, [
      h(GitLabAchievements, { awards, gitlabYear: ACHIEVEMENT_YEAR, instanceUrl: ON_GITLAB_COM }),
    ]),
});

export const Achievements: Story = { render: theAchievementsCard(AWARDS.contributor) };

export const AchievementsNotAvailable: Story = { render: theAchievementsCard(undefined) };

const NO_MERGE_REQUESTS = { publicMergeRequests: [], privateMergeRequests: [] };

const grid = (children: VNode[]) => h('div', { class: 'gl-grid gl-grid-cols-1 lg:gl-grid-cols-2 gl-gap-5' }, children);

const awardsOf = ({ sources }: StoryFixture): AwardSources => ({
  publicAwards: (sources.awards?.publicAwards ?? []).map((award) => ({ ...award, description: null, avatarUrl: null })),
  privateAwards: sources.awards?.privateAwards ?? [],
});

const dashboardOf = (fixture: StoryFixture) => () => ({
  setup: () => {
    const { subject: userInfo, sources: story } = fixture;
    const capabilities = EVERY_CAPABILITY;
    const achievements = awardsOf(fixture);
    const gitlabYear = FIXTURE_YEAR;
    const activity = { ...story, gitlabYear };
    const owner = { currentUser: userInfo.username, instanceUrl: ON_GITLAB_COM, capabilities };
    const { sections: order, yourYear } = dashboardLayout({ userInfo, capabilities, story, achievements }, gitlabYear);
    const sections: Record<DashboardSection, () => VNode[]> = {
      yourYear: () => (yourYear ? [h(PrivateYearPanel, { userInfo, yourYear, gitlabYear })] : []),
      activity: () => [
        h(ContributionHeatmap, { ...activity, capabilities }),
        grid([
          h(ProductivityStreak, { ...activity, lastUpdated: READ_ON.toISOString() }),
          h(TimePatterns, activity),
          h(WeekdayHeatmap, activity),
          h(MonthlyMomentum, activity),
        ]),
      ],
      mergeRequests: () => [
        h(MergeRequestStats, {
          authoredMergeRequests: NO_MERGE_REQUESTS,
          reviewedMergeRequests: NO_MERGE_REQUESTS,
          capabilities,
        }),
        h(ReviewSpeedGauge, { authoredMergeRequests: story.authoredMergeRequests, reviewsGiven: 0 }),
      ],
      issues: () => [
        h(IssueEpicStats, {
          issues: { publicIssues: [], privateIssues: [] },
          epics: { publicEpics: [], privateEpics: [] },
          capabilities,
        }),
      ],
      code: () => [
        grid([
          h(GitLabCIStats, {
            assignedMRs: NO_MERGE_REQUESTS,
            authoredMRs: NO_MERGE_REQUESTS,
            reviewedMRs: NO_MERGE_REQUESTS,
          }),
          h(GitLabDiffAnalytics, {
            publicAssignedMergeRequests: [],
            publicAuthoredMergeRequests: [],
            publicReviewedMergeRequests: [],
            capabilities,
          }),
        ]),
      ],
      people: () => [
        grid([
          h(GitLabSocialNetwork, {
            ...owner,
            publicAuthoredMergeRequests: [],
            publicReviewedMergeRequests: [],
            publicIssueRecords: [],
            publicEpicRecords: [],
          }),
          h(GitLabMRCollaborators, {
            ...owner,
            publicAssignedMergeRequests: [],
            publicAuthoredMergeRequests: [],
            publicReviewedMergeRequests: [],
          }),
        ]),
        h(GitLabAchievements, { awards: achievements, gitlabYear, instanceUrl: ON_GITLAB_COM }),
      ],
    };
    return () =>
      h('div', { class: `gl-min-h-screen gl-pb-11 ${PAGE_CONTAINER}` }, [
        h(RebasedDashboardHero, { userInfo, capabilities, story, gitlabYear, asOf: READ_ON }),
        h('header', { class: 'gl-pb-5' }, [
          h('h2', { class: 'gl-heading-display gl-mb-0' }, [
            'Your year ',
            h('span', { class: 'gl-text-brand-orange-02p' }, 'at a glance'),
          ]),
        ]),
        h(
          'div',
          { class: 'gl-flex gl-flex-col gl-gap-5' },
          order.flatMap((section) => sections[section]()),
        ),
      ]);
  },
});

export const PrivateYear: Story = { render: dashboardOf(ROUTE_CASES.private) };

export const PrivateYearAwarded: Story = { render: dashboardOf(ROUTE_CASES.privateAwarded) };
