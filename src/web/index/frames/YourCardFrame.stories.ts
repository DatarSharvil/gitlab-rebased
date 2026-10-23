import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { PICK_KEY, savePick } from './cardStatPick';
import { EDGE_CASES, FIXTURE_YEAR, FIXTURES, type StoryFixture } from './figureFixtures';
import { contentFrameMeta, stageFrom } from './frameStorybook';
import YourCardFrame from './YourCardFrame.vue';
import type { CardStatId } from './yourCardFrame';
import { yourCardStage } from './yourCardStage';

const cardOf = ({ subject, figures, capabilities }: StoryFixture) => ({
  username: subject.username,
  avatarUrl: subject.avatarUrl,
  gitlabYear: FIXTURE_YEAR,
  figures: { ...figures, capabilities },
});

const reader = (fixture: StoryFixture): Story => ({ args: cardOf(fixture), parameters: stageFrom(fixture) });

const meta = {
  title: 'Frames/Your card',
  ...contentFrameMeta(() => yourCardStage(undefined)),
  component: YourCardFrame,
  args: { ...cardOf(FIXTURES.pioneer), progress: 1 },
  beforeEach: () => localStorage.removeItem(PICK_KEY),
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

const remembering = (fixture: StoryFixture, pick: CardStatId[]): Story => ({
  ...reader(fixture),
  beforeEach: () => savePick(() => localStorage, pick),
});

export const AllStatsChosen: Story = remembering(FIXTURES.maximum, [
  'merged',
  'reviews',
  'people',
  'streak',
  'haul',
  'fastest',
]);

export const NoStatsChosen: Story = remembering(FIXTURES.maximum, []);

export const SomeStatsChosen: Story = remembering(FIXTURES.engine, ['fastest', 'streak']);

export const LongUsername: Story = reader({
  ...FIXTURES.artisan,
  subject: { ...FIXTURES.artisan.subject, username: 'aoife.byrne-ni-mhurchu.frontend-foundations' },
});
