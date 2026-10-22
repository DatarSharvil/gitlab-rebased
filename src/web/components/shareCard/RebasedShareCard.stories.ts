import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { ShareCardFigures } from '../../figures/shareCard';
import { codePersonality } from '../../index/codePersonality';
import { FIGURES, FIXTURE_YEAR, PERSONALITIES } from '../../index/frames/figureFixtures';
import type { StoryFigures } from '../../index/storyFigures';
import RebasedShareCard from './RebasedShareCard.vue';

const cardOf = (story: StoryFigures, overrides: Partial<ShareCardFigures> = {}): ShareCardFigures => ({
  username: 'rebased-reviewer',
  year: FIXTURE_YEAR,
  archetype: codePersonality(story).title,
  mergeRequests: story.totalAuthoredMRs,
  reviews: story.totalReviewedMRs,
  comments: story.totalComments,
  longestStreakDays: 14,
  averageMergeHours: story.totalMergedMRs > 0 ? story.averageMRCycleTime : null,
  ...overrides,
});

const meta = {
  component: RebasedShareCard,
  args: { figures: cardOf(FIGURES.typical) },
  argTypes: { width: { control: { type: 'range', min: 300, max: 1200, step: 1 } } },
  parameters: { layout: 'centered' },
} satisfies Meta<typeof RebasedShareCard>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Typical: Story = {};

export const Zero: Story = { args: { figures: cardOf(FIGURES.zero, { longestStreakDays: 0 }) } };

export const One: Story = { args: { figures: cardOf(FIGURES.one, { longestStreakDays: 1 }) } };

export const Large: Story = { args: { figures: cardOf(FIGURES.large, { longestStreakDays: 366 }) } };

export const LongUsername: Story = {
  args: { figures: cardOf(FIGURES.typical, { username: 'a-very-long-username-at-the-limit-of-39' }) },
};

export const DaysToMerge: Story = { args: { figures: cardOf(FIGURES.typical, { averageMergeHours: 211 }) } };

export const NothingMerged: Story = { args: { figures: cardOf(FIGURES.typical, { averageMergeHours: null }) } };

export const DiffStatsWithheld: Story = { args: { figures: cardOf(FIGURES.typical, { archetype: null }) } };

export const Guardian: Story = { args: { figures: cardOf(PERSONALITIES.guardian) } };

export const Mentor: Story = { args: { figures: cardOf(PERSONALITIES.mentor) } };

export const Machine: Story = { args: { figures: cardOf(PERSONALITIES.machine) } };

export const Builder: Story = { args: { figures: cardOf(PERSONALITIES.builder) } };

export const Refactorer: Story = { args: { figures: cardOf(PERSONALITIES.refactorer) } };

export const Artisan: Story = { args: { figures: cardOf(PERSONALITIES.artisan) } };

/** About the width LinkedIn and Slack draw a link preview at in a feed. */
export const InAFeed: Story = { args: { width: 552 } };
