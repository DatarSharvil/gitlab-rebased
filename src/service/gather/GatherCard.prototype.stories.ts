// PROTOTYPE, throwaway: GatherCard's stories and replies reused, in either treatment.
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import type { Application } from '../authorising/authorisation';
import { asToday, TREATMENT, type Treatment } from '../index/treatment.prototype';
import GatherCardPrototype from './GatherCard.prototype.vue';
import * as Today from './GatherCard.stories';
import GatherCard from './GatherCard.vue';

interface Args {
  application?: Application;
  treatment: Treatment;
}

const meta = {
  title: 'Prototype/GatherCard',
  args: { ...Today.default.args, ...TREATMENT.args },
  argTypes: TREATMENT.argTypes,
  parameters: { ...Today.default.parameters, ...TREATMENT.parameters },
  render: (args) => ({
    setup: () => () => {
      const { treatment, ...props } = args;
      return treatment === 'today' ? asToday(h(GatherCard, props), 'gl-max-w-80') : h(GatherCardPrototype, props);
    },
  }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const SignedIn: Story = { ...Today.SignedIn };
