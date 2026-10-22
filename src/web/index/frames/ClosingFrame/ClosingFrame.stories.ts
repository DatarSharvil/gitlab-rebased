import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { FIXTURE_YEAR } from '../figureFixtures';
import { FRAME_META } from '../frameStorybook';
import { SUBJECTS } from '../subjectFixtures';
import ClosingFrame from './ClosingFrame.vue';

const meta = {
  title: 'Frames/Closing',
  ...FRAME_META,
  component: ClosingFrame,
  args: { userInfo: SUBJECTS.typical, gitlabYear: FIXTURE_YEAR, base: '', progress: 1 },
} satisfies Meta<typeof ClosingFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Typical: Story = {};
