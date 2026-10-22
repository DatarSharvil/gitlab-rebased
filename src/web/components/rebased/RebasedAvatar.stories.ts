import type { ComponentPropsAndSlots, Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import RebasedAvatar from './RebasedAvatar.vue';

type Props = ComponentPropsAndSlots<typeof RebasedAvatar>;

const SIZES: Props['size'][] = [24, 32, 40, 44, 48, 64];

const row = (avatars: Props[]) => ({
  setup: () => () =>
    h(
      'div',
      { class: 'gl-flex gl-flex-wrap gl-items-center gl-gap-4' },
      avatars.map((args) => h(RebasedAvatar, { ...args })),
    ),
});

const meta = {
  component: RebasedAvatar,
  argTypes: {
    size: { control: 'inline-radio', options: SIZES },
  },
  args: { entityName: 'rebased-demo', size: 48 },
} satisfies Meta<typeof RebasedAvatar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Sizes: Story = {
  render: (args) => row(SIZES.map((size) => ({ ...args, size }))),
};

export const Initials: Story = {
  render: (args) =>
    row(
      ['rebased-demo', 'a-viewer', 'release-tools', 'ada.lovelace', 'grace_hopper', 'x'].map((entityName) => ({
        ...args,
        entityName,
      })),
    ),
};
