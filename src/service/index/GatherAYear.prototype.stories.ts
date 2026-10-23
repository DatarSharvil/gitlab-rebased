// PROTOTYPE, throwaway: GatherAYear's stories, replies and plays reused, in either treatment.
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h, ref } from 'vue';
import type { YearHeld } from '../serving/yourYears';
import { askedForAGather } from '../testing/stories';
import { scripted } from './flow.prototype';
import GatherAYearPrototype from './GatherAYear.prototype.vue';
import * as Today from './GatherAYear.stories';
import GatherAYear from './GatherAYear.vue';
import StorySurface from './StorySurface.prototype.vue';
import { type Gathering, REST } from './storyLights.prototype';
import { asToday, TREATMENT, type Treatment } from './treatment.prototype';

interface Args {
  joinedAt: string;
  years: readonly YearHeld[];
  offersAGather?: boolean;
  treatment: Treatment;
}

const without = ({ treatment: _, ...props }: Args) => props;

const meta = {
  title: 'Prototype/GatherAYear',
  args: { ...Today.default.args, ...TREATMENT.args },
  argTypes: TREATMENT.argTypes,
  parameters: TREATMENT.parameters,
  render: (args) => ({
    setup: () => {
      const year = ref(new Date().getUTCFullYear());
      const gathering = ref<Gathering>(REST);
      const follow = (asked: number, now: Gathering) => {
        year.value = asked;
        gathering.value = now;
      };

      return () =>
        args.treatment === 'today'
          ? asToday(h(GatherAYear, without(args)))
          : h(StorySurface, { year: year.value, gathering: gathering.value, invented: true }, () =>
              h(GatherAYearPrototype, { ...without(args), onGathering: follow }),
            );
    },
  }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Queued: Story = { ...Today.Queued } as Story;
export const QueuedWithAGatherInBrowser: Story = { ...Today.QueuedWithAGatherInBrowser } as Story;
export const Running: Story = { ...Today.Running } as Story;
export const WaitingOnGitLab: Story = { ...Today.WaitingOnGitLab } as Story;
export const Stored: Story = { ...Today.Stored } as Story;
export const Stopped: Story = { ...Today.Stopped } as Story;
export const Refused: Story = { ...Today.Refused } as Story;

/** Not one of the service's states: every state a server run reports, one per poll, to watch them follow on. */
export const PrototypeAWholeRun: Story = {
  beforeEach: () => scripted({ signedIn: true, poll: 0 })(),
  play: askedForAGather,
};
