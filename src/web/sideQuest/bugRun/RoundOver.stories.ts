import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { action } from 'storybook/actions';
import { h } from 'vue';
import RoundOver from './RoundOver.vue';
import '../../index/game/gameButtons.css';
import '../../index/game/gameTokens.css';

const LEADERBOARD = '/bug-run/leaderboard';

const meta = {
  title: 'Side quest/Round over',
  component: RoundOver,
  parameters: { layout: 'fullscreen' },
  argTypes: { context: { control: 'inline-radio', options: ['play', 'gather'] } },
  args: {
    context: 'play',
    endedBy: 'crawler',
    score: '0140',
    best: '0210',
    newBest: false,
    onTheBoard: false,
    leaderboard: undefined,
    onAgain: action('again'),
    onLeave: action('leave'),
  },
  render: (args) => () =>
    h(
      'div',
      {
        class: 'game-tokens',
        style:
          'display: grid; place-items: center; height: 100vh; padding: 24px; container-type: size; background: var(--ink); color: var(--fg); font-family: var(--f-mono)',
      },
      [h(RoundOver, args)],
    ),
} satisfies Meta<typeof RoundOver>;

export default meta;

type Story = StoryObj<typeof meta>;

export const OnAFork: Story = {};
export const WithABoard: Story = { args: { leaderboard: LEADERBOARD } };
export const NewBestOnTheBoard: Story = {
  args: { leaderboard: LEADERBOARD, score: '0210', newBest: true, onTheBoard: true },
};
export const NewBestOnTheBoardFromTheLoader: Story = {
  args: { context: 'gather', leaderboard: LEADERBOARD, score: '0210', newBest: true, onTheBoard: true },
};
