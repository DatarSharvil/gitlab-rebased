import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { FIXTURE_YEAR, FIXTURES } from './figureFixtures';
import { beacons } from './game/levels/beacons';
import { beaconsRoute } from './game/levels/beaconsRoute';
import { bigClimb } from './game/levels/bigClimb';
import { bigClimbRoute } from './game/levels/bigClimbRoute';
import { glowWater } from './game/levels/glowWater';
import { glowWaterRoute } from './game/levels/glowWaterRoute';
import type { LevelPlan } from './levelStorybook';
import type { Reading } from './reading';
import StoryGame from './StoryGame.vue';
import { storyLevels } from './storyLevels';

type ReadingArgs = Required<Reading>;

const meta: Meta<ReadingArgs> = {
  title: 'Prototype/Reading while playing',
  parameters: { layout: 'fullscreen' },
  argTypes: {
    louder: { control: 'boolean', description: 'Larger HUD and caption text' },
    highlight: { control: 'boolean', description: 'A short flash when something changes' },
    beat: { control: 'boolean', description: 'The runner holds 0.8 s when the payoff lands' },
    nearRunner: { control: 'boolean', description: 'Toasts just above the runner' },
  },
  args: { louder: false, highlight: false, beat: false, nearRunner: false },
};

export default meta;

type Story = StoryObj<typeof meta>;

const playing = (plan: LevelPlan): Story => ({
  render: (args) => {
    const figures = FIXTURES.guardian.figures;
    const context = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };
    const story = storyLevels(figures, context).find((each) => each.id === plan.id);
    if (!story) throw new Error(`these figures leave the ${plan.id} level out of the run`);
    const level = plan.build(story, context);
    return () => h(StoryGame, { story, level, moment: 'playable', route: plan.route(), reading: { ...args } });
  },
});

export const GlowWater: Story = {
  name: 'Glow water',
  ...playing({ id: 'glow-water', build: glowWater, route: glowWaterRoute }),
  tags: ['live'],
};
export const Beacons: Story = { ...playing({ id: 'beacons', build: beacons, route: beaconsRoute }), tags: ['live'] };
export const BigClimb: Story = {
  name: 'The big climb',
  ...playing({ id: 'big-climb', build: bigClimb, route: bigClimbRoute }),
  tags: ['live'],
};
