import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import type { BadgeVariant } from './badge';
import RebasedBadge from './RebasedBadge.vue';

const VARIANTS: BadgeVariant[] = ['neutral', 'info', 'success', 'danger', 'tier'];

const meta = {
  component: RebasedBadge,
  argTypes: { default: { control: 'text' } },
  args: { default: 'opened' },
} satisfies Meta<typeof RebasedBadge>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  render: () => ({
    setup: () => () =>
      h(
        'div',
        { class: 'gl-flex gl-flex-wrap gl-gap-3' },
        VARIANTS.map((variant) => h(RebasedBadge, { variant }, () => variant)),
      ),
  }),
};

export const Link: Story = { args: { variant: 'tier', default: '@reviewer', href: '#' } };
