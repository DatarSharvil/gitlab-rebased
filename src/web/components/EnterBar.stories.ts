import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import '../index/game/gameTokens.css';
import EnterBar from './EnterBar.vue';

const meta = {
  component: EnterBar,
  args: { default: 'Share your card' },
  render:
    ({ default: label, ...props }) =>
    () =>
      h('div', { class: 'game-tokens', style: { padding: '24px', background: '#0f0e13' } }, [
        h(EnterBar, props, () => label),
      ]),
} satisfies Meta<typeof EnterBar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const White: Story = {};

export const Prompt: Story = { args: { prompt: true, icon: 'tanuki', default: 'Sign in with GitLab' } };
