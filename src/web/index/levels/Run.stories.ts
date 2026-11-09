import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { LIVE } from '../../testing/visualShots';
import { DUO_CASES, EDGE_CASES, FIXTURE_YEAR, FIXTURES, type StoryFixture } from '../figureFixtures';
import StoryRun, { type RunOpening } from '../StoryRun.vue';

interface RunArgs {
  opens: RunOpening;
}

const meta = {
  title: 'Levels/Run',
  parameters: { layout: 'fullscreen' },
  argTypes: { opens: { control: { type: 'inline-radio' }, options: ['loader', 'ready', 'card'] } },
  args: { opens: 'loader' },
  render: (args, { parameters }) => {
    const fixture: StoryFixture = parameters.fixture ?? FIXTURES.guardian;
    const context = { reader: fixture.subject, gitlabYear: FIXTURE_YEAR };
    return () => h(StoryRun, { key: args.opens, figures: fixture.figures, context, opens: args.opens });
  },
} satisfies Meta<RunArgs>;

export default meta;

type Story = StoryObj<typeof meta>;

const opening = (opens: RunOpening, fixture: StoryFixture = FIXTURES.guardian): Story => ({
  args: { opens },
  parameters: { fixture },
  ...(opens === 'loader' && { tags: [LIVE] }),
});

export const Run: Story = opening('loader');
export const Loader: Story = opening('ready');
export const LevelCard: Story = opening('card');

export const Minimum: Story = opening('loader', FIXTURES.minimum);
export const Maximum: Story = opening('loader', FIXTURES.maximum);
export const NothingMerged: Story = opening('loader', { ...FIXTURES.guardian, figures: EDGE_CASES.nothingMerged });
export const DuoReviews: Story = opening('loader', { ...FIXTURES.guardian, figures: DUO_CASES.reviewed });
