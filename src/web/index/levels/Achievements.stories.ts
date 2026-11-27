import type { StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { ACHIEVEMENT_CASES, FIXTURE_YEAR, FIXTURES } from '../figureFixtures';
import { LEVEL_PLANS } from '../game/levelPlans';
import type { Moment } from '../game/playLevel';
import { achievementsCopy } from '../levelCopy';
import { framesOf } from '../levelObjects';
import { keptClearOf, levelMeta, levelStory } from '../levelStorybook';
import { runPlan } from '../runPlan';
import StoryGame from '../StoryGame.vue';

const meta = {
  title: 'Levels/Achievements',
  ...levelMeta('achievements'),
};

export default meta;

type Story = StoryObj<typeof meta>;

export const Arrival: Story = levelStory(ACHIEVEMENT_CASES.journey, 'arrival');
export const Playable: Story = { ...levelStory(ACHIEVEMENT_CASES.journey, 'playable'), tags: ['live'] };

export const ContributorJourney: Story = levelStory(ACHIEVEMENT_CASES.journey);
export const SingleAchievement: Story = levelStory(ACHIEVEMENT_CASES.single);
export const TopContributorLevel: Story = levelStory(ACHIEVEMENT_CASES.topTier);
export const SelfManaged: Story = levelStory(ACHIEVEMENT_CASES.selfManaged);
export const ContributorLevelOnly: Story = levelStory(ACHIEVEMENT_CASES.levelOnly);
export const FirstContributorLevel: Story = levelStory(ACHIEVEMENT_CASES.firstLevel);
export const LevelOutranksTheRow: Story = levelStory(ACHIEVEMENT_CASES.outranked);
export const LevelHeldFromAnEarlierYear: Story = levelStory(ACHIEVEMENT_CASES.carried);
export const HackathonPlaces: Story = levelStory(ACHIEVEMENT_CASES.podium);
export const HackathonPlacesPlayable: Story = { ...levelStory(ACHIEVEMENT_CASES.podium, 'playable'), tags: ['live'] };
export const ManyAchievements: Story = levelStory(ACHIEVEMENT_CASES.many);
export const ManyAchievementsPlayable: Story = {
  ...levelStory(ACHIEVEMENT_CASES.many, 'playable'),
  tags: ['live'],
};

const uncapped = (moment: Moment): Story => ({
  args: { moment },
  render: (args) => {
    const figures = ACHIEVEMENT_CASES.many;
    const context = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };
    const capped = runPlan(figures, context).levels.find(({ id }) => id === 'achievements');
    if (!capped) throw new Error('these figures leave the achievements level out of the run');
    const story = {
      ...capped,
      copy: achievementsCopy(figures, Number.POSITIVE_INFINITY),
      objects: { frames: framesOf(figures.achievements, Number.POSITIVE_INFINITY) },
    };
    const { build, route } = LEVEL_PLANS.achievements;
    return () =>
      h(StoryGame, {
        ref: keptClearOf,
        key: args.moment,
        story,
        level: build(story, context),
        moment: args.moment,
        route: route(),
      });
  },
});

export const Uncapped: Story = uncapped('payoff');
export const UncappedPlayable: Story = { ...uncapped('playable'), tags: ['live'] };
export const NothingToCount: Story = levelStory(FIXTURES.guardian.figures);
