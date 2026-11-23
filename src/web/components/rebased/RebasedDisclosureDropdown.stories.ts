import type { Meta, StoryObj } from '@storybook/vue3-vite';
import RebasedDisclosureDropdown from './RebasedDisclosureDropdown.vue';

const meta = {
  component: RebasedDisclosureDropdown,
  args: {
    toggleText: '2026',
    items: [
      { text: '2026', href: '#2026', current: true },
      { text: '2025', href: '#2025', current: false },
    ],
  },
  argTypes: {
    placement: { control: 'inline-radio', options: ['bottom-start', 'bottom-end'] },
  },
  decorators: [
    () => ({
      template:
        '<div class="gl-flex gl-items-start gl-justify-center gl-p-5" style="min-height: 200px"><story /></div>',
    }),
  ],
} satisfies Meta<typeof RebasedDisclosureDropdown>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Open: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: '2026' }));
  },
};

export const OpenAtTheEnd: Story = {
  args: { placement: 'bottom-end' },
  play: Open.play,
};
