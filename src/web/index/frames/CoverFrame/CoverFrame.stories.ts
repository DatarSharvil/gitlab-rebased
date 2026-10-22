import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { FIXTURE_YEAR } from '../figureFixtures';
import { FRAME_META } from '../frameStorybook';
import { SUBJECTS } from '../subjectFixtures';
import CoverFrame from './CoverFrame.vue';

const meta = {
  title: 'Frames/Cover',
  ...FRAME_META,
  component: CoverFrame,
  args: { userInfo: SUBJECTS.typical, gitlabYear: FIXTURE_YEAR, progress: 0 },
} satisfies Meta<typeof CoverFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Typical: Story = {};

export const NoAvatar: Story = { args: { userInfo: SUBJECTS.noAvatar } };

export const LongName: Story = { args: { userInfo: SUBJECTS.longName } };
