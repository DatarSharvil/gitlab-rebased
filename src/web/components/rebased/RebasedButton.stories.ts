import type { ComponentPropsAndSlots, Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import RebasedAvatar from './RebasedAvatar.vue';
import RebasedButton from './RebasedButton.vue';

type Props = ComponentPropsAndSlots<typeof RebasedButton>;

const button = ({ default: label, ...props }: Props) => h(RebasedButton, props, label ? () => label : undefined);

const row = (buttons: Props[]) => ({
  setup: () => () =>
    h(
      'div',
      { class: 'gl-flex gl-flex-wrap gl-items-center gl-gap-3' },
      buttons.map((args) => button(args)),
    ),
});

const meta = {
  component: RebasedButton,
  argTypes: { default: { control: 'text' } },
  args: { default: 'Button' },
} satisfies Meta<typeof RebasedButton>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  render: (args) =>
    row([
      { ...args, default: 'Default primary', variant: 'default', category: 'primary' },
      { ...args, default: 'Default tertiary', variant: 'default', category: 'tertiary' },
      { ...args, default: 'Confirm', variant: 'confirm', category: 'primary' },
      { ...args, default: 'Danger', variant: 'danger', category: 'primary' },
    ]),
};

export const Sizes: Story = {
  render: (args) =>
    row([
      { ...args, default: 'Medium', size: 'medium' },
      { ...args, default: 'Small', size: 'small' },
      { ...args, default: '', icon: 'filter', size: 'medium' },
      { ...args, default: '', icon: 'filter', size: 'small' },
      { ...args, default: 'Medium tertiary', size: 'medium', category: 'tertiary' },
      { ...args, default: 'Small tertiary', size: 'small', category: 'tertiary' },
    ]),
};

const ACTIONS = [
  { icon: 'home', label: 'Rebased story' },
  { icon: 'dashboard', label: 'Dashboard' },
  { icon: 'moon', label: 'Switch to dark mode' },
] as const;

export const IconsInTheActionBar: Story = {
  render: () => ({
    setup: () => () =>
      h(
        'div',
        { class: 'gl-flex gl-items-center gl-gap-3' },
        ACTIONS.map(({ icon, label }) => h(RebasedButton, { category: 'tertiary', icon, 'aria-label': label })),
      ),
  }),
};

export const HoldingAnAvatar: Story = {
  render: () => ({
    setup: () => () =>
      h(
        'div',
        { class: 'gl-flex gl-items-center gl-gap-3' },
        ['ada.lovelace', 'grace_hopper'].map((entityName) =>
          h(
            RebasedButton,
            { category: 'tertiary', href: '#', 'aria-label': `${entityName} on GitLab` },
            { icon: () => h(RebasedAvatar, { entityName, size: 32 }) },
          ),
        ),
      ),
  }),
};

export const Selected: Story = {
  render: (args) =>
    row([
      { ...args, default: 'Selected', selected: true },
      { ...args, default: 'Not selected', selected: false },
      { ...args, default: 'Not selected', category: 'tertiary', selected: false },
    ]),
};

export const WithIcon: Story = { args: { default: 'Filter', icon: 'filter' } };

export const IconOnly: Story = {
  render: (args) =>
    row([
      { ...args, default: '', icon: 'filter' },
      { ...args, default: '', icon: 'filter', category: 'tertiary' },
      { ...args, default: '', icon: 'filter', selected: true },
    ]),
};

export const Loading: Story = {
  render: (args) =>
    row([
      { ...args, default: 'Loading', loading: true },
      { ...args, default: 'Loading', variant: 'confirm', loading: true },
    ]),
};

export const Link: Story = {
  args: { default: 'External link', icon: 'external-link', href: 'https://example.com', category: 'tertiary' },
};
