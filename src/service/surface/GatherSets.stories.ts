import type { Meta, StoryObj } from '@storybook/vue3-vite';
import GatherSets from './GatherSets.vue';
import StorySurface from './StorySurface.vue';
import { TREATMENT_ARG } from './treatment';

const meta = {
  component: GatherSets,
  args: { share: 4 / 9, treatment: 'today' },
  argTypes: TREATMENT_ARG,
  parameters: { layout: 'fullscreen' },
  render: (args) => ({
    components: { GatherSets, StorySurface },
    setup: () => ({ args }),
    template: `<StorySurface :gathering="{ kind: 'sets', done: 4, of: 9, held: false }" :treatment="args.treatment">
      <GatherSets v-bind="args"><span>4 of 9 record sets</span></GatherSets>
    </StorySurface>`,
  }),
} satisfies Meta<typeof GatherSets>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithRecordSets: Story = {
  args: {
    sets: [
      { name: 'User info', tallies: [] },
      {
        name: 'Issues',
        tallies: [
          { label: 'public issues', count: 176 },
          { label: 'private issues', count: 12 },
        ],
      },
      { name: 'Epics', tallies: [{ label: 'public epics', count: 19 }] },
      { name: 'Contributions', tallies: [{ label: 'events', count: 1033 }] },
      { name: 'Authored merge requests' },
      { name: 'Reviewed merge requests' },
    ],
  },
};
