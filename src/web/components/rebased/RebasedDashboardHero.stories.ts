import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import LiveEmblem from '../../dashboard/LiveEmblem.vue';
import {
  FIXTURE_YEAR,
  FIXTURES,
  linesWithheld,
  READ_ON,
  ROUTE_CASES,
  type StoryFixture,
} from '../../index/figureFixtures';
import { PAGE_CONTAINER } from '../pageContainer';
import RebasedDashboardHero from './RebasedDashboardHero.vue';

const heroOf = ({ subject, sources }: StoryFixture, diffStats = true) => ({
  userInfo: subject,
  capabilities: { diffStats },
  story: sources,
  gitlabYear: FIXTURE_YEAR,
  asOf: READ_ON,
});

const meta = {
  component: RebasedDashboardHero,
  args: heroOf(FIXTURES.guardian),
  parameters: { layout: 'fullscreen' },
  decorators: [() => ({ template: `<div class="${PAGE_CONTAINER}"><story /></div>` })],
} satisfies Meta<typeof RebasedDashboardHero>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Guardian: Story = {};

export const Mentor: Story = { args: heroOf(FIXTURES.mentor) };

export const Engine: Story = { args: heroOf(FIXTURES.engine) };

export const Pioneer: Story = { args: heroOf(FIXTURES.pioneer) };

export const Refactorer: Story = { args: heroOf(FIXTURES.refactorer) };

export const Artisan: Story = { args: heroOf(FIXTURES.artisan) };

export const Minimum: Story = { args: heroOf(FIXTURES.minimum) };

export const Sparse: Story = { args: heroOf(FIXTURES.sparse) };

export const Maximum: Story = { args: heroOf(FIXTURES.maximum) };

export const ArchetypeWithheld: Story = { args: heroOf(linesWithheld(FIXTURES.guardian), false) };

export const NothingMerged: Story = { args: heroOf(ROUTE_CASES.productManager) };

export const PrivateYear: Story = { args: heroOf(ROUTE_CASES.private) };

export const WithTheLiveEmblem: Story = {
  render: (args) => ({
    setup: () => () => h(RebasedDashboardHero, args, { emblem: () => h(LiveEmblem, { archetype: 'guardian' }) }),
  }),
};
