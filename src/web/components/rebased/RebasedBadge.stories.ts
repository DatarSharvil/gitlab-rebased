import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import type { BadgeVariant } from './badge';
import RebasedBadge from './RebasedBadge.vue';

const VARIANTS: BadgeVariant[] = ['neutral', 'info', 'success', 'danger', 'tier'];

interface Args {
  variant: BadgeVariant;
  text: string;
  href: string;
}

const meta = {
  args: { variant: 'neutral', text: 'opened', href: '' },
  argTypes: { variant: { control: 'inline-radio', options: VARIANTS } },
  render: (args) => ({
    setup: () => () => h(RebasedBadge, { variant: args.variant, href: args.href || undefined }, () => args.text),
  }),
} satisfies Meta<Args>;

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

export const Link: Story = { args: { variant: 'tier', text: '@reviewer', href: '#' } };
