import type { ComponentPropsAndSlots, Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import RebasedButton from '../RebasedButton/RebasedButton.vue';
import type { CardVariant } from './card';
import RebasedCard from './RebasedCard.vue';

type Props = ComponentPropsAndSlots<typeof RebasedCard>;

const card = ({ default: text, ...props }: Props) => h(RebasedCard, props, () => text);

const grid = (cards: Props[]) => ({
  setup: () => () =>
    h(
      'div',
      { class: 'gl-grid gl-grid-cols-3 gl-gap-5' },
      cards.map((args) => card(args)),
    ),
});

const VARIANTS: CardVariant[] = ['default', 'subtle', 'success', 'warning', 'brand'];

const meta = {
  component: RebasedCard,
  argTypes: { default: { control: 'text' } },
  args: { default: 'A card holds one thing the page reports.' },
} satisfies Meta<typeof RebasedCard>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  render: (args) => grid(VARIANTS.map((variant) => ({ ...args, variant, default: variant }))),
};

export const Padding: Story = {
  render: (args) =>
    grid([
      { ...args, padding: 'default', default: 'Default padding' },
      { ...args, padding: 'compact', default: 'Compact padding' },
    ]),
};

export const Radius: Story = {
  render: (args) =>
    grid([
      { ...args, radius: 'xl', default: 'Extra large radius, the default variant’s' },
      { ...args, radius: 'lg', default: 'Large radius, every other variant’s' },
    ]),
};

export const Header: Story = {
  render: ({ default: text, ...args }) => ({
    setup: () => () =>
      h('div', { class: 'gl-grid gl-grid-cols-2 gl-gap-5' }, [
        h(RebasedCard, { ...args, title: 'Merge request trends' }, () => text),
        h(
          RebasedCard,
          { ...args, title: 'Weekly activity pattern', description: 'When you work during the week, in UTC' },
          {
            filters: () => h(RebasedButton, null, () => 'A filter control'),
            default: () => text,
          },
        ),
      ]),
  }),
};
