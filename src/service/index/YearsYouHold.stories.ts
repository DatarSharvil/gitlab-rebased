import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { useArgs } from 'storybook/preview-api';
import { h } from 'vue';
import type { YearHeld } from '../serving/yourYears';
import { YEARS } from '../testing/storyAnswers';
import YearsYouHold from './YearsYouHold.vue';

interface Args {
  years: readonly YearHeld[];
}

const meta = {
  args: { years: YEARS },
  parameters: { answers: { 'DELETE /years': { status: 204 } } },
  render: (args) => {
    const [, updateArgs] = useArgs<Args>();

    return {
      setup: () => () =>
        h('div', { class: 'gl-max-w-62' }, [
          h(YearsYouHold, {
            years: args.years,
            onTakenDown: (taken: string) => updateArgs({ years: args.years.filter(({ year }) => year !== taken) }),
          }),
        ]),
    };
  },
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

const opened: Story['play'] = async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByText(/^My years/));
};

const confirming: Story['play'] = async (context) => {
  await opened(context);
  await context.userEvent.click(await context.canvas.findByRole('button', { name: 'Delete my 2025' }));
};

export const Default: Story = {};

export const Open: Story = { play: opened };

export const ConfirmingADelete: Story = { play: confirming };

export const DeleteRefused: Story = {
  parameters: { answers: { 'DELETE /years': { status: 409, json: { refused: 'Your 2025 is being gathered.' } } } },
  play: async (context) => {
    await confirming(context);
    await context.userEvent.click(await context.canvas.findByRole('button', { name: 'Yes' }));
  },
};
