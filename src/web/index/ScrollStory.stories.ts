import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { FIXTURE_YEAR, FIXTURES, type StoryFixture } from './frames/figureFixtures';
import ScrollStory from './ScrollStory.vue';
import { storyFrames } from './storyFrames';

const framesOf = ({ subject, figures, capabilities }: StoryFixture) => ({
  frames: storyFrames(figures, { userInfo: subject, capabilities, gitlabYear: FIXTURE_YEAR }),
});

const meta = {
  title: 'Homepage story',
  component: ScrollStory,
  args: framesOf(FIXTURES.guardian),
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof ScrollStory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Minimum: Story = { args: framesOf(FIXTURES.minimum) };

export const Sparse: Story = { args: framesOf(FIXTURES.sparse) };

export const Maximum: Story = { args: framesOf(FIXTURES.maximum) };

export const Guardian: Story = { args: framesOf(FIXTURES.guardian) };

export const Mentor: Story = { args: framesOf(FIXTURES.mentor) };

export const Engine: Story = { args: framesOf(FIXTURES.engine) };

export const Pioneer: Story = { args: framesOf(FIXTURES.pioneer) };

export const Refactorer: Story = { args: framesOf(FIXTURES.refactorer) };

export const Artisan: Story = { args: framesOf(FIXTURES.artisan) };
