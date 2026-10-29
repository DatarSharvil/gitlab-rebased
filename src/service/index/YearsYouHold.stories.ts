import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { useArgs } from 'storybook/preview-api';
import { h } from 'vue';
import type { YearHeld } from '../serving/yourYears';
import StorySurface from '../surface/StorySurface.vue';
import { TREATMENT_ARG } from '../surface/treatment';
import { YEARS } from '../testing/stories';
import YearsYouHold from './YearsYouHold.vue';

const meta = {
  component: YearsYouHold,
  args: { years: YEARS, treatment: 'today' },
  argTypes: TREATMENT_ARG,
  parameters: { layout: 'fullscreen', replies: { 'DELETE /years': { status: 204 } } },
  decorators: [
    (_, { args }) => ({
      components: { StorySurface },
      template:
        args.treatment === 'new'
          ? '<StorySurface treatment="new"><story /></StorySurface>'
          : '<StorySurface><div class="gl-max-w-62"><story /></div></StorySurface>',
    }),
  ],
  render: (args) => {
    const [, updateArgs] = useArgs<{ years: readonly YearHeld[] }>();

    return {
      setup: () => () =>
        h(YearsYouHold, {
          years: args.years,
          treatment: args.treatment,
          onTakenDown: (taken: string) => updateArgs({ years: args.years.filter(({ year }) => year !== taken) }),
        }),
    };
  },
} satisfies Meta<typeof YearsYouHold>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Open: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByText(/^My years/));
  },
};

export const ConfirmingADelete: Story = {
  play: async (context) => {
    await Open.play?.(context);
    await context.userEvent.click(await context.canvas.findByRole('button', { name: 'Delete my 2025' }));
  },
};

export const DeleteRefused: Story = {
  parameters: { replies: { 'DELETE /years': { status: 409, json: { refused: 'Your 2025 is being gathered.' } } } },
  play: async (context) => {
    await ConfirmingADelete.play?.(context);
    await context.userEvent.click(await context.canvas.findByRole('button', { name: 'Yes' }));
  },
};
