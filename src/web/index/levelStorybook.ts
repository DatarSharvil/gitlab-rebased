import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { LIVE } from '../testing/visualShots';
import { FIXTURE_YEAR, FIXTURES } from './frames/figureFixtures';
import type { Level } from './game/engine';
import { type KeyScript, MOMENTS, type Moment } from './game/playLevel';
import StoryGame from './StoryGame.vue';
import type { StoryFigures } from './storyFigures';
import type { StoryContext } from './storyFrames';
import { type LevelId, type StoryLevel, storyLevels } from './storyLevels';

export interface LevelPlan {
  id: LevelId;
  build: (story: StoryLevel, context: StoryContext) => Level;
  route: () => KeyScript;
}

export interface LevelArgs {
  moment: Moment;
}

export const levelMeta = (plan: LevelPlan): Meta<LevelArgs> => ({
  parameters: { layout: 'fullscreen' },
  argTypes: { moment: { control: { type: 'inline-radio' }, options: [...MOMENTS] } },
  args: { moment: 'payoff' },
  render: (args, { parameters }) => {
    const figures: StoryFigures = parameters.figures ?? FIXTURES.guardian.figures;
    const context: StoryContext = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };
    const story = storyLevels(figures, context).find((each) => each.id === plan.id);
    if (!story) throw new Error(`these figures leave the ${plan.id} level out of the run`);
    return () =>
      h(StoryGame, {
        key: args.moment,
        story,
        level: plan.build(story, context),
        moment: args.moment,
        route: plan.route(),
      });
  },
});

export const levelStory = (figures: StoryFigures, moment: Moment = 'payoff'): StoryObj<Meta<LevelArgs>> => ({
  args: { moment },
  parameters: { figures },
  ...(moment === 'playable' && { tags: [LIVE] }),
});
