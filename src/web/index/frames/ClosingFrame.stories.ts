import type { Meta, StoryObj } from '@storybook/vue3-vite';
import ClosingFrame from './ClosingFrame.vue';
import { FIXTURE_YEAR } from './figureFixtures';
import { FRAME_PARAMETERS, NARROW, onStoryBackground, PROGRESS_ARG_TYPES, WIDE } from './frameStorybook';
import { SUBJECTS } from './subjectFixtures';

const meta = {
  component: ClosingFrame,
  argTypes: PROGRESS_ARG_TYPES,
  args: { userInfo: SUBJECTS.typical, gitlabYear: FIXTURE_YEAR, base: '', progress: 1 },
  parameters: FRAME_PARAMETERS,
  decorators: [onStoryBackground],
} satisfies Meta<typeof ClosingFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Entering: Story = { args: { progress: 0.15 } };

export const Narrow: Story = { globals: NARROW };

export const Wide: Story = { globals: WIDE };
