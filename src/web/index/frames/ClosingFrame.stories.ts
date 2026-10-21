import type { Meta, StoryObj } from '@storybook/vue3-vite';
import ClosingFrame from './ClosingFrame.vue';
import { FIXTURE_YEAR } from './figureFixtures';
import { FRAME_META, NARROW, WIDE } from './frameStorybook';
import { SUBJECTS } from './subjectFixtures';

const meta = {
  title: 'Frames/Closing',
  ...FRAME_META,
  component: ClosingFrame,
  args: { userInfo: SUBJECTS.typical, gitlabYear: FIXTURE_YEAR, base: '', progress: 1 },
} satisfies Meta<typeof ClosingFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Entering: Story = { args: { progress: 0.15 } };

export const Narrow: Story = { globals: NARROW };

export const Wide: Story = { globals: WIDE };
