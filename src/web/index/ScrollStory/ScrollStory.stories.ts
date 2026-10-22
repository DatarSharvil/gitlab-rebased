import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { FIGURES, FIXTURE_YEAR } from '../frames/figureFixtures';
import { SUBJECTS } from '../frames/subjectFixtures';
import { storyFrames } from '../storyFrames';
import ScrollStory from './ScrollStory.vue';

const frames = storyFrames(FIGURES.typical, {
  userInfo: SUBJECTS.typical,
  capabilities: EVERY_CAPABILITY,
  gitlabYear: FIXTURE_YEAR,
  base: '',
});

const meta = {
  title: 'Homepage story/Typical year',
  component: ScrollStory,
  args: { frames },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof ScrollStory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const TypicalYear: Story = { name: 'Typical year' };
