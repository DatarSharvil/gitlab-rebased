import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { EDGE_CASES, FIXTURE_YEAR, FIXTURES, linesWithheld, type StoryFixture } from './figureFixtures';
import { figuresStory, onStageMeta } from './frameStorybook';
import YourCardFrame from './YourCardFrame.vue';
import { yourCardStage } from './yourCardStage';

const cardOf = ({ subject, figures }: StoryFixture) => ({
  username: subject.username,
  avatarUrl: subject.avatarUrl,
  gitlabYear: FIXTURE_YEAR,
  figures,
});

const reader = (fixture: StoryFixture): Story => ({ args: cardOf(fixture), ...figuresStory(fixture.figures) });

const meta = {
  title: 'Frames/Your card',
  ...onStageMeta(yourCardStage()),
  component: YourCardFrame,
  args: { ...cardOf(FIXTURES.pioneer), progress: 1 },
} satisfies Meta<typeof YourCardFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Minimum: Story = reader(FIXTURES.minimum);
export const Sparse: Story = reader(FIXTURES.sparse);
export const Maximum: Story = reader(FIXTURES.maximum);
export const Guardian: Story = reader(FIXTURES.guardian);
export const Mentor: Story = reader(FIXTURES.mentor);
export const Engine: Story = reader(FIXTURES.engine);
export const Pioneer: Story = reader(FIXTURES.pioneer);
export const Refactorer: Story = reader(FIXTURES.refactorer);
export const Artisan: Story = reader(FIXTURES.artisan);

export const NothingMerged: Story = reader({ ...FIXTURES.guardian, figures: EDGE_CASES.nothingMerged });

export const LinesWithheld: Story = reader(linesWithheld(FIXTURES.guardian));

export const BestsUnknown: Story = reader({
  ...FIXTURES.mentor,
  figures: {
    ...FIXTURES.mentor.figures,
    longestStreak: null,
    longestOpen: null,
    fastestMergeHours: null,
    joinedAt: null,
  },
});

export const LongUsername: Story = reader({
  ...FIXTURES.artisan,
  subject: { ...FIXTURES.artisan.subject, username: 'aoife.byrne-ni-mhurchu.frontend-foundations' },
});
