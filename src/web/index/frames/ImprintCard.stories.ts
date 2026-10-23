import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { stageCells } from '../stage';
import { FIXTURE_YEAR, FIXTURES, type StoryFixture, withheld } from './figureFixtures';
import ImprintCard from './ImprintCard.vue';
import { cardFace } from './yourCardFrame';
import { cardArt } from './yourCardStage';

const cardOf = ({ subject, figures, capabilities }: StoryFixture) => {
  const sources = { ...figures, capabilities };
  return {
    art: cardArt(sources, stageCells(figures.totalMergedMRs).count),
    face: cardFace(sources, subject.username),
    year: FIXTURE_YEAR,
    avatarUrl: subject.avatarUrl,
  };
};

const meta = {
  title: 'Frames/Your card/Imprint card',
  component: ImprintCard,
  parameters: { layout: 'centered', backgrounds: { disable: true } },
  args: cardOf(FIXTURES.pioneer),
} satisfies Meta<typeof ImprintCard>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Pioneer: Story = {};

export const LightInk: Story = { args: cardOf(FIXTURES.refactorer) };

export const NoArchetype: Story = { args: cardOf({ ...FIXTURES.guardian, capabilities: withheld('diffStats') }) };

export const NoStats: Story = { args: { ...cardOf(FIXTURES.guardian), face: { handle: '@priya.raman', stats: [] } } };
