// PROTOTYPE, throwaway: YearsYouHold's stories, replies and plays reused, in either treatment.
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { useArgs } from 'storybook/preview-api';
import { h } from 'vue';
import type { YearHeld } from '../serving/yourYears';
import StorySurface from './StorySurface.prototype.vue';
import { REST } from './storyLights.prototype';
import { asToday, TREATMENT, type Treatment } from './treatment.prototype';
import * as Today from './YearsYouHold.stories';
import YearsYouHold from './YearsYouHold.vue';

interface Args {
  years: readonly YearHeld[];
  treatment: Treatment;
}

const meta = {
  title: 'Prototype/YearsYouHold',
  args: { ...Today.default.args, ...TREATMENT.args },
  argTypes: TREATMENT.argTypes,
  parameters: { ...Today.default.parameters, ...TREATMENT.parameters },
  render: (args) => {
    const [, updateArgs] = useArgs<Args>();
    const held = () =>
      h(YearsYouHold, {
        years: args.years,
        onTakenDown: (taken: string) => updateArgs({ years: args.years.filter(({ year }) => year !== taken) }),
      });

    return {
      setup: () => () =>
        args.treatment === 'today'
          ? asToday(held())
          : h(StorySurface, { year: new Date().getUTCFullYear(), gathering: REST }, () =>
              h('div', { class: 'gl-max-w-62 [&_ul]:bg-[rgba(19,18,25,.82)] [&_ul]:backdrop-blur-sm' }, [held()]),
            ),
    };
  },
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Open: Story = { ...Today.Open } as Story;
export const ConfirmingADelete: Story = { ...Today.ConfirmingADelete } as Story;
