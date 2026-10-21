import type { Meta, StoryObj } from '@storybook/vue3-vite';
import CoverFrame from './CoverFrame.vue';
import { FIXTURE_YEAR } from './figureFixtures';
import { FRAME_PARAMETERS, NARROW, onStoryBackground, PROGRESS_ARG_TYPES, WIDE } from './frameStorybook';
import { SUBJECTS } from './subjectFixtures';

const meta = {
  component: CoverFrame,
  argTypes: PROGRESS_ARG_TYPES,
  args: { userInfo: SUBJECTS.typical, gitlabYear: FIXTURE_YEAR, progress: 0 },
  parameters: FRAME_PARAMETERS,
  decorators: [onStoryBackground],
} satisfies Meta<typeof CoverFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Narrow: Story = { globals: NARROW };

export const Wide: Story = { globals: WIDE };

export const NoAvatarNarrow: Story = { args: { userInfo: SUBJECTS.noAvatar }, globals: NARROW };

export const NoAvatarWide: Story = { args: { userInfo: SUBJECTS.noAvatar }, globals: WIDE };

export const LongNameNarrow: Story = { args: { userInfo: SUBJECTS.longName }, globals: NARROW };

export const LongNameWide: Story = { args: { userInfo: SUBJECTS.longName }, globals: WIDE };
