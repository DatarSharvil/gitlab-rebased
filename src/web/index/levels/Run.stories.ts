import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { FROM_LOADER } from '../deepLink';
import { DUO_CASES, EDGE_CASES, FIXTURE_INSTANCE, FIXTURE_YEAR, FIXTURES, type StoryFixture } from '../figureFixtures';
import { invite } from '../invitation';
import StoryRun, { type RunOpening } from '../StoryRun.vue';

interface RunArgs {
  opens: RunOpening;
}

const meta = {
  title: 'Levels/Run',
  parameters: { layout: 'fullscreen' },
  argTypes: { opens: { control: { type: 'inline-radio' }, options: ['boot', 'level-card'] } },
  args: { opens: 'boot' },
  render: (args, { parameters }) => {
    const fixture: StoryFixture = parameters.fixture ?? FIXTURES.guardian;
    const context = { reader: fixture.subject, gitlabYear: FIXTURE_YEAR, instanceUrl: FIXTURE_INSTANCE };
    return () => h(StoryRun, { key: args.opens, figures: fixture.figures, context, opens: args.opens });
  },
} satisfies Meta<RunArgs>;

export default meta;

type Story = StoryObj<typeof meta>;

const opening = (opens: RunOpening, fixture: StoryFixture = FIXTURES.guardian): Story => ({
  args: { opens },
  parameters: { fixture },
});

export const Run: Story = { ...opening('boot'), tags: ['live'] };
export const LevelCard: Story = opening('level-card');

export const FromTheLoader: Story = {
  ...opening('boot'),
  tags: ['live'],
  beforeEach: () => {
    history.replaceState(null, '', FROM_LOADER);
    return () => history.replaceState(null, '', location.pathname + location.search);
  },
};

export const Minimum: Story = { ...opening('boot', FIXTURES.minimum), tags: ['live'] };
export const Maximum: Story = { ...opening('boot', FIXTURES.maximum), tags: ['live'] };
export const NothingMerged: Story = {
  ...opening('boot', { ...FIXTURES.guardian, figures: EDGE_CASES.nothingMerged }),
  tags: ['live'],
};
export const DuoReviews: Story = {
  ...opening('boot', { ...FIXTURES.guardian, figures: DUO_CASES.reviewed }),
  tags: ['live'],
};
export const Visitor: Story = {
  ...opening('boot', FIXTURES.maximum),
  tags: ['live'],
  beforeEach: () => {
    invite({ href: '/' });
    return () => invite(undefined);
  },
};
