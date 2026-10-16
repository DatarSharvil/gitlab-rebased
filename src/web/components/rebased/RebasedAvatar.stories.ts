import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import RebasedAvatar from './RebasedAvatar.vue';

type Size = 24 | 32 | 40 | 48 | 64;

interface Args {
  entityName: string;
  size: Size;
}

const SIZES: Size[] = [24, 32, 40, 48, 64];

const row = (avatars: Args[]) => ({
  setup: () => () =>
    h(
      'div',
      { class: 'gl-flex gl-flex-wrap gl-items-center gl-gap-4' },
      avatars.map((args) => h(RebasedAvatar, { ...args })),
    ),
});

const meta = {
  argTypes: {
    size: { control: 'inline-radio', options: SIZES },
  },
  args: { entityName: 'rebased-demo', size: 48 },
  render: (args) => ({ setup: () => () => h(RebasedAvatar, { ...args }) }),
} satisfies Meta<Args>;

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
