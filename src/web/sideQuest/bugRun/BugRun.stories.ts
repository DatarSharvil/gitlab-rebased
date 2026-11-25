import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { action } from 'storybook/actions';
import { computed, h } from 'vue';
import { memoryStorage } from '../../testing/memoryStorage';
import BugRun from './BugRun.vue';
import { SEEN_KEY } from './storage';
import type { Context } from './titleCard';
import { TUNING, type Tuning } from './world';

type TuningKey = keyof Tuning;

interface BugRunArgs extends Tuning {
  context: Context;
  progress: number;
  done: boolean;
  status: string;
  reducedMotion: boolean;
  seed: number;
  touch: boolean;
  hitboxes: boolean;
  still?: number;
}

const TUNING_KEYS = Object.keys(TUNING) as TuningKey[];

const meta = {
  title: 'Side quest/Bug run',
  parameters: { layout: 'fullscreen' },
  argTypes: {
    context: { control: 'inline-radio', options: ['play', 'gather'] },
    progress: { control: { type: 'range', min: 0, max: 1, step: 0.01 } },
    still: { control: { type: 'number', min: 0, step: 0.1 } },
    ...Object.fromEntries(TUNING_KEYS.map((key) => [key, { control: 'number', table: { category: 'Tuning' } }])),
  },
  args: {
    context: 'play',
    progress: 0,
    done: false,
    status: 'Gathering your 2026. Reading merge requests 42 / 71',
    reducedMotion: false,
    seed: 2026,
    touch: false,
    hitboxes: false,
    ...TUNING,
  },
  render: (args, { parameters }) => {
    const tuning = computed(() => Object.fromEntries(TUNING_KEYS.map((key) => [key, args[key]])) as Tuning);
    const storage = memoryStorage(new Map(parameters.firstLoaderVisit ? [] : [[SEEN_KEY, '1']]));
    return () =>
      h('div', { style: 'height: 100vh' }, [
        h(BugRun, {
          context: args.context,
          progress: args.progress,
          done: args.done,
          status: args.status,
          reducedMotion: args.reducedMotion,
          seed: args.seed,
          touch: args.touch,
          hitboxes: args.hitboxes,
          still: args.still,
          tuning: tuning.value,
          storage,
          onStartRun: action('start-run'),
          onLeave: action('leave'),
        }),
      ]);
  },
} satisfies Meta<BugRunArgs>;

export default meta;

type Story = StoryObj<typeof meta>;

export const PickedToPlay: Story = {};
export const WhileGathering: Story = { args: { context: 'gather', progress: 0.42 } };
export const GatheringDone: Story = { args: { context: 'gather', progress: 1, done: true } };
export const FirstLoaderVisit: Story = {
  args: { context: 'gather', progress: 0.42 },
  parameters: { firstLoaderVisit: true },
};
export const HowToPlayWhilePaused: Story = {
  args: { context: 'gather', progress: 0.42 },
  play: async ({ canvas, userEvent }) => {
    await userEvent.keyboard('p');
    await userEvent.click(await canvas.findByRole('button', { name: 'How to play' }));
  },
};
export const HowToPlayAfterARound: Story = {
  args: { context: 'gather', progress: 0.42 },
  play: async ({ canvas, userEvent }) => {
    await userEvent.keyboard('{ArrowRight>}');
    await canvas.findByRole('heading', { name: 'Round over' }, { timeout: 30_000 });
    await userEvent.keyboard('{/ArrowRight}');
    await userEvent.click(await canvas.findByRole('button', { name: 'How to play' }));
  },
};
export const ReducedMotion: Story = { args: { reducedMotion: true } };
export const TouchPad: Story = { args: { touch: true } };
export const Debug: Story = { args: { hitboxes: true, seed: 1 } };
export const Still: Story = { args: { seed: 1, still: 17.3 } };
