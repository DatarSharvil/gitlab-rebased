import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { PAGE_CONTAINER } from '../components/pageContainer';
import { ACHIEVEMENT_YEAR, AWARDS, ON_GITLAB_COM } from '../figures/achievementFixtures';
import type { AwardSources } from '../figures/achievements';
import { DashboardHead } from '../testing/dashboardHead';
import GitLabAchievements from './people/GitLabAchievements.vue';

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
