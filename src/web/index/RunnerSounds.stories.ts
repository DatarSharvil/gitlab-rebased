import type { Meta, StoryObj } from '@storybook/vue3-vite';
import RunnerSoundBench from './RunnerSoundBench.vue';

const meta = {
  title: 'Runner sounds',
  component: RunnerSoundBench,
  parameters: { layout: 'centered' },
} satisfies Meta<typeof RunnerSoundBench>;

export default meta;

export const Bench: StoryObj<typeof meta> = {};
