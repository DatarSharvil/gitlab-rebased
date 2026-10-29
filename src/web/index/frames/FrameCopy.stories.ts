import type { Meta, StoryObj } from '@storybook/vue3-vite';
import FrameCopy from './FrameCopy.vue';
import { FRAME_META } from './frameStorybook';

const meta = {
  title: 'Frames/Frame copy',
  ...FRAME_META,
  component: FrameCopy,
  args: {
    progress: 0.5,
    eyebrow: 'THE TRAIL  03 / 08',
    copy: {
      headline: ['You made ', { figure: 495, key: true }, ' contributions. That’s a lot of road.'],
      body: [['Across ', { figure: 137 }, ' days, including a ', { figure: '17-day streak' }, ' (Nov 4 to Nov 20).']],
    },
  },
} satisfies Meta<typeof FrameCopy>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Dimmed: Story = {
  args: {
    eyebrow: 'BUILD WITH GITLAB',
    copy: {
      headline: [{ figure: 'GitLab began with a commit.', dim: true }, ' Now millions of people build together.'],
      body: [['You’re part of how it keeps growing.']],
    },
  },
};

export const Shortest: Story = {
  args: { copy: { headline: ['Your trail starts ', { figure: 'here', key: true }, '.'], body: [] } },
};

export const WithheldClause: Story = {
  name: 'Withheld clause',
  args: {
    copy: {
      headline: ['You’re ', { figure: 'The Pioneer', key: true }, '.'],
      body: [
        ['You added ', { figure: undefined }, ' more than you removed.'],
        ['A Pioneer lays new ground for everyone to walk on.'],
      ],
    },
  },
};

export const StageOnTheLeft: Story = {
  name: 'Stage on the left',
  args: { side: 'left' },
};
