import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { type ShareCardFigures, shareCardOf } from '../../figures/shareCard';
import { FIXTURE_YEAR, FIXTURES, type StoryFixture, withheld } from '../../index/frames/figureFixtures';
import RebasedShareCard from './RebasedShareCard.vue';

const cardOf = ({ subject, figures, capabilities }: StoryFixture): ShareCardFigures =>
  shareCardOf({ ...figures, capabilities }, subject.username, FIXTURE_YEAR);

const meta = {
  component: RebasedShareCard,
  args: { figures: cardOf(FIXTURES.pioneer) },
  argTypes: { width: { control: { type: 'range', min: 300, max: 1200, step: 1 } } },
  parameters: { layout: 'centered' },
} satisfies Meta<typeof RebasedShareCard>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Minimum: Story = { args: { figures: cardOf(FIXTURES.minimum) } };

export const Sparse: Story = { args: { figures: cardOf(FIXTURES.sparse) } };

export const Maximum: Story = { args: { figures: cardOf(FIXTURES.maximum) } };

export const Guardian: Story = { args: { figures: cardOf(FIXTURES.guardian) } };

export const Mentor: Story = { args: { figures: cardOf(FIXTURES.mentor) } };

export const Engine: Story = { args: { figures: cardOf(FIXTURES.engine) } };

export const Pioneer: Story = { args: { figures: cardOf(FIXTURES.pioneer) } };

export const Refactorer: Story = { args: { figures: cardOf(FIXTURES.refactorer) } };

export const Artisan: Story = { args: { figures: cardOf(FIXTURES.artisan) } };

export const ArchetypeWithheld: Story = {
  args: { figures: cardOf({ ...FIXTURES.maximum, capabilities: withheld('diffStats') }) },
};

export const NoStats: Story = {
  args: (() => {
    const figures = cardOf(FIXTURES.sparse);
    return { figures: { ...figures, face: { ...figures.face, stats: [] } } };
  })(),
};

/** About the width LinkedIn and Slack draw a link preview at in a feed. */
export const InAFeed: Story = { args: { width: 552 } };
