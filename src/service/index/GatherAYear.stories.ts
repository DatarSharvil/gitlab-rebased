import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h, ref } from 'vue';
import StorySurface from '../surface/StorySurface.vue';
import { type Gathering, REST } from '../surface/storyLights';
import { TREATMENT_ARG } from '../surface/treatment';
import { A_VIEWER, A_WHOLE_RUN, askedForAGather, IN_AN_HOUR, refusing, theQueue, YEARS } from '../testing/stories';
import GatherAYear from './GatherAYear.vue';

const meta = {
  component: GatherAYear,
  args: { joinedAt: A_VIEWER.joinedAt, years: [], offersAGather: false, treatment: 'today' },
  argTypes: TREATMENT_ARG,
  parameters: { layout: 'fullscreen' },
  render: (args) => ({
    setup: () => {
      const year = ref<number>();
      const gathering = ref<Gathering>(REST);
      const follow = (asked: number, now: Gathering) => {
        year.value = asked;
        gathering.value = now;
      };

      return () =>
        h(StorySurface, { year: year.value, gathering: gathering.value, treatment: args.treatment }, () =>
          h(GatherAYear, { ...args, onGathering: follow }),
        );
    },
  }),
} satisfies Meta<typeof GatherAYear>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const YearsHeld: Story = { args: { years: YEARS } };

export const Queued: Story = {
  parameters: { replies: theQueue({ state: 'queued', position: 3 }) },
  play: askedForAGather,
};

export const QueuedWithAGatherInBrowser: Story = { ...Queued, args: { offersAGather: true } };

export const Running: Story = {
  parameters: { replies: theQueue({ state: 'running', sets: 4, of: 9 }) },
  play: askedForAGather,
};

export const WaitingOnGitLab: Story = {
  parameters: { replies: theQueue({ state: 'waiting', until: IN_AN_HOUR, sets: 4, of: 9 }) },
  play: askedForAGather,
};

export const Stored: Story = {
  parameters: { replies: theQueue({ state: 'stored', at: `/${A_VIEWER.username}/2026` }) },
  play: askedForAGather,
};

export const Stopped: Story = { parameters: { replies: theQueue({ state: 'stopped' }) }, play: askedForAGather };

export const Refused: Story = {
  parameters: { replies: refusing(429, 'Ask again in ten minutes.') },
  play: askedForAGather,
};

export const AWholeRun: Story = { parameters: { replies: A_WHOLE_RUN }, play: askedForAGather };
