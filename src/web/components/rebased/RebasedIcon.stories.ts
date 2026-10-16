import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { ICONS, type IconName, type IconSize } from './icon';
import RebasedIcon from './RebasedIcon.vue';

interface Args {
  name: IconName;
  size: IconSize;
}

const SIZES: IconSize[] = [12, 14, 16, 24];

const meta = {
  argTypes: {
    name: { control: 'select', options: ICONS },
    size: { control: 'inline-radio', options: SIZES },
  },
  args: { name: 'tanuki', size: 16 },
  render: (args) => ({ setup: () => () => h(RebasedIcon, { name: args.name, size: args.size }) }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Gallery: Story = {
  render: (args) => ({
    setup: () => () =>
      h(
        'ul',
        { class: 'gl-m-0 gl-p-0 gl-list-none gl-grid gl-grid-cols-6 gl-gap-4' },
        ICONS.map((name) =>
          h('li', { class: 'gl-flex gl-flex-col gl-items-center gl-gap-2 gl-p-3 gl-text-sm gl-text-subtle' }, [
            h(RebasedIcon, { name, size: args.size, class: 'gl-text-default' }),
            name,
          ]),
        ),
      ),
  }),
};

export const Sizes: Story = {
  render: (args) => ({
    setup: () => () =>
      h(
        'div',
        { class: 'gl-flex gl-items-end gl-gap-5' },
        SIZES.map((size) =>
          h('div', { class: 'gl-flex gl-flex-col gl-items-center gl-gap-2 gl-text-sm gl-text-subtle' }, [
            h(RebasedIcon, { name: args.name, size, class: 'gl-text-default' }),
            `${size}`,
          ]),
        ),
      ),
  }),
};
