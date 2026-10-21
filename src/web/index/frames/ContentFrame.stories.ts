import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import ContentFrame from './ContentFrame.vue';
import { FRAME_PARAMETERS, NARROW, onStoryBackground, WIDE } from './frameStorybook';

const placeholder = () => ({
  copy: () => [
    h('p', { class: 'gl-text-brand-gray-02 gl-mb-5' }, 'Merge requests'),
    h('p', { class: 'gl-text-[clamp(60px,min(19vw,11vh),100px)] gl-font-bold gl-leading-1 gl-mb-5' }, '39'),
    h('p', { class: 'gl-text-600 gl-font-semibold gl-mb-0' }, 'Merge requests you opened this year.'),
  ],
  visualisation: () => h('div', { class: 'gl-size-full gl-bg-alpha-light-16', 'aria-label': 'Visualisation' }),
});

const meta = {
  component: ContentFrame,
  args: { flip: false },
  parameters: FRAME_PARAMETERS,
  decorators: [onStoryBackground],
  render: (args) => ({ setup: () => () => h(ContentFrame, args, placeholder()) }),
} satisfies Meta<typeof ContentFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Flipped: Story = { args: { flip: true } };

export const Narrow: Story = { globals: NARROW };

export const NarrowFlipped: Story = { args: { flip: true }, globals: NARROW };

export const Wide: Story = { globals: WIDE };

export const WideFlipped: Story = { args: { flip: true }, globals: WIDE };
