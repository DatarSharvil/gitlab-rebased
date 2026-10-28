import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { imprintCells } from '../imprint';
import { cardArt } from './cardScene';
import { FIXTURE_YEAR, FIXTURES, linesWithheld, type StoryFixture } from './figureFixtures';
import ImprintCard from './ImprintCard.vue';
import { cardFace } from './yourCardFrame';

const cardOf = ({ subject, figures }: StoryFixture) => ({
  art: cardArt(figures, imprintCells(figures.totalMergedMRs).count),
  face: cardFace(figures, subject.username),
  year: FIXTURE_YEAR,
  avatarUrl: subject.avatarUrl,
});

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

export const NoArchetype: Story = { args: cardOf(linesWithheld(FIXTURES.guardian)) };

export const NoStats: Story = { args: { ...cardOf(FIXTURES.guardian), face: { handle: '@priya.raman', stats: [] } } };
