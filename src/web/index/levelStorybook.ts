import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { LIVE } from '../testing/visualShots';
import { FIXTURE_YEAR, FIXTURES } from './figureFixtures';
import type { LevelPlan } from './game/levelPlans';
import { MOMENTS, type Moment } from './game/playLevel';
import StoryGame from './StoryGame.vue';
import type { StoryFigures } from './storyFigures';
import type { StoryContext } from './storyLevels';
import { storyLevels } from './storyLevels';

export type { LevelPlan };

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
        invitation: parameters.invitation,
        whoseYear: `@${context.reader.username}'s ${FIXTURE_YEAR}`,
      });
  },
});

export const levelStory = (figures: StoryFigures, moment: Moment = 'payoff'): StoryObj<Meta<LevelArgs>> => ({
  args: { moment },
  parameters: { figures },
  ...(moment === 'playable' && { tags: [LIVE] }),
});

export const visitorStory = (figures: StoryFigures): StoryObj<Meta<LevelArgs>> => ({
  ...levelStory(figures, 'arrival'),
  parameters: { figures, invitation: { href: '/' } },
});
