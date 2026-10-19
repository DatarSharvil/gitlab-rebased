import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import type { CardPadding, CardRadius, CardVariant } from './card';
import RebasedButton from './RebasedButton.vue';
import RebasedCard from './RebasedCard.vue';

interface Args {
  variant: CardVariant;
  padding: CardPadding;
  radius?: CardRadius;
  text: string;
}

const card = ({ text, ...props }: Args) => h(RebasedCard, props, () => text);

const grid = (cards: Args[]) => ({
  setup: () => () =>
    h(
      'div',
      { class: 'gl-grid gl-grid-cols-3 gl-gap-5' },
      cards.map((args) => card(args)),
    ),
});

const VARIANTS: CardVariant[] = ['default', 'subtle', 'success', 'warning', 'brand'];

const meta = {
  argTypes: {
    variant: { control: 'inline-radio', options: VARIANTS },
    padding: { control: 'inline-radio', options: ['default', 'compact'] },
    radius: { control: 'inline-radio', options: [undefined, 'lg', 'xl'] },
  },
  args: { variant: 'default', padding: 'default', text: 'A card holds one thing the page reports.' },
  render: (args) => ({ setup: () => () => card(args) }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  render: (args) => grid(VARIANTS.map((variant) => ({ ...args, variant, text: variant }))),
};

export const Padding: Story = {
  render: (args) =>
    grid([
      { ...args, padding: 'default', text: 'Default padding' },
      { ...args, padding: 'compact', text: 'Compact padding' },
    ]),
};

export const Radius: Story = {
  render: (args) =>
    grid([
      { ...args, radius: 'xl', text: 'Extra large radius, the default variant’s' },
      { ...args, radius: 'lg', text: 'Large radius, every other variant’s' },
    ]),
};

export const Header: Story = {
  render: (args) => ({
    setup: () => () =>
      h('div', { class: 'gl-grid gl-grid-cols-2 gl-gap-5' }, [
        h(RebasedCard, { ...args, title: 'Merge Request Trends' }, () => args.text),
        h(
          RebasedCard,
          { ...args, title: 'Weekly Activity Pattern', description: 'When you work during the week, in UTC' },
          {
            filters: () => h(RebasedButton, null, () => 'A filter control'),
            default: () => args.text,
          },
        ),
      ]),
  }),
};
