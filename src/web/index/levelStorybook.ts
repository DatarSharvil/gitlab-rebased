import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { FIXTURE_INSTANCE, FIXTURE_YEAR, FIXTURES } from './figureFixtures';
import { LEVEL_PLANS } from './game/levelPlans';
import { MOMENTS, type Moment } from './game/playLevel';
import StoryGame from './StoryGame.vue';
import type { StoryFigures } from './storyFigures';
import type { LevelId, StoryContext } from './storyLevels';
import { seenBy, storyLevels } from './storyLevels';

export interface LevelArgs {
  moment: Moment;
}

export const levelMeta = (id: LevelId): Meta<LevelArgs> => ({
  parameters: { layout: 'fullscreen' },
  argTypes: { moment: { control: { type: 'inline-radio' }, options: [...MOMENTS] } },
  args: { moment: 'payoff' },
  render: (args, { parameters }) => {
    const figures: StoryFigures = parameters.figures ?? FIXTURES.guardian.figures;
    const context: StoryContext = {
      reader: FIXTURES.guardian.subject,
      gitlabYear: FIXTURE_YEAR,
      instanceUrl: FIXTURE_INSTANCE,
    };
    const found = storyLevels(figures, context).find((each) => each.id === id);
    if (!found) throw new Error(`these figures leave the ${id} level out of the run`);
    const story = seenBy(found, parameters.invitation !== undefined);
    const { build, route } = LEVEL_PLANS[id];
    return () =>
      h(StoryGame, {
        key: args.moment,
        story,
        level: build(story, context),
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

export const visitorStory = (figures: StoryFigures): StoryObj<Meta<LevelArgs>> => ({
  ...levelStory(figures, 'arrival'),
  parameters: { figures, invitation: { href: '/' } },
});
