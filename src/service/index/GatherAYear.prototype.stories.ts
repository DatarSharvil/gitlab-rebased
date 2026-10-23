// PROTOTYPE, throwaway: GatherAYear's stories, replies and plays reused, in either treatment.
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h, ref } from 'vue';
import type { RunState } from '../running/queue';
import type { YearHeld } from '../serving/yourYears';
import { A_VIEWER, askedForAGather, IN_AN_HOUR } from '../testing/stories';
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

const A_WHOLE_RUN: RunState[] = [
  ...[3, 3, 2, 2, 1, 1].map((position) => ({ state: 'queued' as const, position })),
  ...[0, 1, 1, 2, 3, 3, 4].map((sets) => ({ state: 'running' as const, sets, of: 11 })),
  ...Array.from({ length: 5 }, () => ({ state: 'waiting' as const, until: IN_AN_HOUR, sets: 4, of: 11 })),
  ...[5, 6, 6, 7, 8, 9, 9, 10, 11].map((sets) => ({ state: 'running' as const, sets, of: 11 })),
  { state: 'stored', at: `/${A_VIEWER.username}/2026` },
];

/** Not one of the service's states: every state a server run reports, one per poll, to watch them follow on. */
export const PrototypeAWholeRun: Story = {
  beforeEach: () => {
    const replying = window.fetch;
    let poll = 0;

    window.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      if (url.pathname !== '/runs') return replying.call(window, input, init);
      const state = A_WHOLE_RUN[Math.min(poll, A_WHOLE_RUN.length - 1)];
      poll += 1;
      return Response.json(state);
    };
    return () => {
      window.fetch = replying;
    };
  },
  play: askedForAGather,
};
