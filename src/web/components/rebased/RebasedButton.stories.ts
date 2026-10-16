import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import type { ButtonCategory, ButtonSize, ButtonVariant } from './button';
import { ICONS, type IconName } from './icon';
import RebasedButton from './RebasedButton.vue';

interface Args {
  label: string;
  variant: ButtonVariant;
  category: ButtonCategory;
  size: ButtonSize;
  selected: boolean;
  loading: boolean;
  icon?: IconName;
  href?: string;
}

const button = ({ label, ...props }: Args) => h(RebasedButton, props, label ? () => label : undefined);

const row = (buttons: Args[]) => ({
  setup: () => () =>
    h(
      'div',
      { class: 'gl-flex gl-flex-wrap gl-items-center gl-gap-3' },
      buttons.map((args) => button(args)),
    ),
});

const meta = {
  argTypes: {
    variant: { control: 'inline-radio', options: ['default', 'confirm', 'danger'] },
    category: { control: 'inline-radio', options: ['primary', 'tertiary'] },
    size: { control: 'inline-radio', options: ['small', 'medium'] },
    icon: { control: 'select', options: [undefined, ...ICONS] },
    href: { control: 'text' },
  },
  args: { label: 'Button', variant: 'default', category: 'primary', size: 'medium', selected: false, loading: false },
  render: (args) => ({ setup: () => () => button(args) }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  render: (args) =>
    row([
      { ...args, label: 'Default primary', variant: 'default', category: 'primary' },
      { ...args, label: 'Default tertiary', variant: 'default', category: 'tertiary' },
      { ...args, label: 'Confirm', variant: 'confirm', category: 'primary' },
      { ...args, label: 'Danger', variant: 'danger', category: 'primary' },
    ]),
};

export const Sizes: Story = {
  render: (args) =>
    row([
      { ...args, label: 'Medium', size: 'medium' },
      { ...args, label: 'Small', size: 'small' },
      { ...args, label: '', icon: 'filter', size: 'medium' },
      { ...args, label: '', icon: 'filter', size: 'small' },
    ]),
};

export const Selected: Story = {
  render: (args) =>
    row([
      { ...args, label: 'Selected', selected: true },
      { ...args, label: 'Not selected', selected: false },
      { ...args, label: 'Not selected', category: 'tertiary', selected: false },
    ]),
};

export const WithIcon: Story = { args: { label: 'Filter', icon: 'filter' } };

export const IconOnly: Story = {
  render: (args) =>
    row([
      { ...args, label: '', icon: 'hamburger' },
      { ...args, label: '', icon: 'hamburger', category: 'tertiary' },
      { ...args, label: '', icon: 'hamburger', selected: true },
    ]),
};

export const Loading: Story = {
  render: (args) =>
    row([
      { ...args, label: 'Loading', loading: true },
      { ...args, label: 'Loading', variant: 'confirm', loading: true },
    ]),
};

export const Link: Story = {
  args: { label: 'External link', icon: 'external-link', href: 'https://example.com', category: 'tertiary' },
};
