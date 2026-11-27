import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { FROM_LOADER } from '../deepLink';
import {
  DUO_CASES,
  EDGE_CASES,
  FIXTURE_INSTANCE,
  FIXTURE_YEAR,
  FIXTURES,
  ROUTE_CASES,
  type StoryFixture,
} from '../figureFixtures';
import { meet } from '../invitation';
import { probedRun } from '../levelStorybook';
import StoryRun from '../StoryRun.vue';

const meta = {
  title: 'Levels/Run',
  parameters: { layout: 'fullscreen' },
  render: (_args, { parameters }) => {
    const fixture: StoryFixture = parameters.fixture ?? FIXTURES.guardian;
    const context = { reader: fixture.subject, gitlabYear: FIXTURE_YEAR, instanceUrl: FIXTURE_INSTANCE };
    return () => h(StoryRun, { ref: probedRun, figures: fixture.figures, context });
  },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

const opening = (fixture: StoryFixture = FIXTURES.guardian): Story => ({
  parameters: { fixture },
});

export const Run: Story = { ...opening(), tags: ['live'] };

export const FromTheLoader: Story = {
  ...opening(),
  tags: ['live'],
  beforeEach: () => {
    history.replaceState(null, '', FROM_LOADER);
    return () => history.replaceState(null, '', location.pathname + location.search);
  },
};

export const Minimum: Story = { ...opening(FIXTURES.minimum), tags: ['live'] };
export const Maximum: Story = { ...opening(FIXTURES.maximum), tags: ['live'] };
export const NothingMerged: Story = {
  ...opening({ ...FIXTURES.guardian, figures: EDGE_CASES.nothingMerged }),
  tags: ['live'],
};
export const PrivateYear: Story = { ...opening(ROUTE_CASES.private), tags: ['live'] };
export const DuoReviews: Story = {
  ...opening({ ...FIXTURES.guardian, figures: DUO_CASES.reviewed }),
  tags: ['live'],
};
export const Visitor: Story = {
  ...opening(FIXTURES.maximum),
  tags: ['live'],
  beforeEach: () => {
    meet('visitor');
    return () => meet(undefined);
  },
};
