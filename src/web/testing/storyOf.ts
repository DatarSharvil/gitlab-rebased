import { FIXTURE_YEAR, FIXTURES } from '../index/figureFixtures';
import { runPlan } from '../index/runPlan';
import type { StoryFigures } from '../index/storyFigures';
import type { LevelId, StoryContext, StoryLevel } from '../index/storyLevels';

export const STORY_CONTEXT: StoryContext = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

export const storyOf = (id: LevelId, figures: StoryFigures, context: StoryContext = STORY_CONTEXT): StoryLevel => {
  const story = runPlan(figures, context).levels.find((level) => level.id === id);
  if (!story) throw new Error(`these figures leave ${id} out of the run`);
  return story;
};
