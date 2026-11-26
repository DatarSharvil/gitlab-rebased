import { FIXTURE_YEAR, FIXTURES } from '../index/figureFixtures';
import type { StoryFigures } from '../index/storyFigures';
import { type LevelId, type StoryContext, type StoryLevel, storyLevels } from '../index/storyLevels';

export const STORY_CONTEXT: StoryContext = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

export const storyOf = (id: LevelId, figures: StoryFigures): StoryLevel => {
  const story = storyLevels(figures, STORY_CONTEXT).find((level) => level.id === id);
  if (!story) throw new Error(`these figures leave ${id} out of the run`);
  return story;
};
