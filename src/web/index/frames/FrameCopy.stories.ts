import type { Meta, StoryObj } from '@storybook/vue3-vite';
import FrameCopy from './FrameCopy.vue';
import { FRAME_META } from './frameStorybook';

const meta = {
  title: 'Frames/Frame copy',
  ...FRAME_META,
  component: FrameCopy,
  args: {
    progress: 0.5,
    copy: {
      headline: 'Your year had a pulse.',
      body: [
        [{ figure: 'Four' }, ' merges a week, steady as a heartbeat.'],
        ['Then March: ', { figure: 31, key: true }, ', and it took off.'],
      ],
      fact: 'Your heart beats about 100,000 times a day and you never have to think about it. Good rhythm feels effortless.',
      caption: [
        ['peak', 'march, 31'],
        ['avg', '17.7 / month'],
        ['longest_streak', '9 days'],
      ],
    },
  },
} satisfies Meta<typeof FrameCopy>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Longest: Story = {
  args: {
    copy: {
      headline: 'Most of what holds things together can’t be seen.',
      body: [
        ['A merge in ', { figure: 14, key: true }, ' minutes.'],
        ['A streak of ', { figure: 9 }, ' days.'],
        ['And one that took ', { figure: 214 }, ' days, about the length of a trip to Mars.'],
        ['You stuck with it, and you got there.'],
      ],
      fact: 'In a galaxy, most of the mass is matter we can’t see. We know it’s there by what it holds together.',
      caption: [
        ['fastest_merge', '14 min'],
        ['longest_streak', '9 days'],
        ['longest_haul', '214 days'],
        ['reviews', 1_204],
      ],
    },
  },
};

export const Shortest: Story = {
  args: {
    copy: {
      headline: 'Then it multiplied.',
      body: [['Into ', { figure: 1, key: true }, '.']],
      caption: [['shipped', '1 MR']],
    },
  },
};

export const WithheldClause: Story = {
  name: 'Withheld clause',
  args: {
    copy: {
      headline: 'Most of what holds things together can’t be seen.',
      body: [
        [{ figure: 187, key: true }, ' reviews.'],
        [{ figure: undefined }, ' times, someone moved forward because you looked.'],
        ['Quiet work, big effect.'],
      ],
      fact: 'In a galaxy, most of the mass is matter we can’t see. We know it’s there by what it holds together.',
      caption: [
        ['reviews', 187],
        ['moved_someone_forward', undefined],
      ],
    },
  },
};

export const StageOnTheLeft: Story = {
  name: 'Stage on the left',
  args: { side: 'left' },
};
