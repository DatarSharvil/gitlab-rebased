import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { FIGURES, FIXTURE_YEAR } from './frames/figureFixtures';
import { FRAME_PARAMETERS } from './frames/frameStorybook';
import { SUBJECTS } from './frames/subjectFixtures';
import ScrollStory from './ScrollStory.vue';
import { withComponents } from './storyFrameComponents';
import { storyFrames } from './storyFrames';

const frames = withComponents(
  storyFrames(FIGURES.typical, {
    userInfo: SUBJECTS.typical,
    capabilities: EVERY_CAPABILITY,
    gitlabYear: FIXTURE_YEAR,
    base: '',
  }),
);

const meta = {
  title: 'Homepage story/Typical year',
  component: ScrollStory,
  args: { frames },
  parameters: FRAME_PARAMETERS,
} satisfies Meta<typeof ScrollStory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const TypicalYear: Story = { name: 'Typical year' };
