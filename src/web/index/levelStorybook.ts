import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { KEPT_CLEAR } from '../testing/visualShots';
import { FIXTURE_INSTANCE, FIXTURE_YEAR, FIXTURES, type StoryFixture } from './figureFixtures';
import { LEVEL_PLANS } from './game/levelPlans';
import { MOMENTS, type Moment } from './game/playLevel';
import { runPlan } from './runPlan';
import StoryGame from './StoryGame.vue';
import type { StoryFigures } from './storyFigures';
import type { LevelId, StoryContext } from './storyLevels';
import { seenBy } from './storyLevels';

export interface LevelArgs {
  moment: Moment;
}

export const keptClearOf = (game: unknown) => {
  if (game) Reflect.set(window, KEPT_CLEAR, () => (game as { keptClear: () => unknown }).keptClear());
};

export const levelMeta = (id: LevelId): Meta<LevelArgs> => ({
  parameters: { layout: 'fullscreen' },
  argTypes: { moment: { control: { type: 'inline-radio' }, options: [...MOMENTS] } },
  args: { moment: 'payoff' },
  render: (args, { parameters }) => {
    const figures: StoryFigures = parameters.figures ?? FIXTURES.guardian.figures;
    const context: StoryContext = {
      reader: parameters.reader ?? FIXTURES.guardian.subject,
      gitlabYear: FIXTURE_YEAR,
      instanceUrl: FIXTURE_INSTANCE,
    };
    const plan = runPlan(figures, context);
    const found = plan.levels.find((each) => each.id === id);
    if (!found) throw new Error(`these figures leave the ${id} level out of the run`);
    const story = seenBy(found, parameters.invitation !== undefined);
    const { build, route } = LEVEL_PLANS[id];
    return () =>
      h(StoryGame, {
        ref: keptClearOf,
        key: args.moment,
        story,
        level: build(story, plan.context),
        moment: args.moment,
        route: route(),
        invitation: parameters.invitation,
      });
  },
});

export const levelStory = (figures: StoryFigures, moment: Moment = 'payoff'): StoryObj<Meta<LevelArgs>> => ({
  args: { moment },
  parameters: { figures },
});

export const readerStory = (
  { subject, figures }: StoryFixture,
  moment: Moment = 'payoff',
): StoryObj<Meta<LevelArgs>> => ({
  args: { moment },
  parameters: { figures, reader: subject },
});

export const visitorStory = (figures: StoryFigures): StoryObj<Meta<LevelArgs>> => ({
  ...levelStory(figures, 'arrival'),
  parameters: { figures, invitation: { href: '/' } },
});
