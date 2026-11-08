import type { LevelId, StoryLevel } from '../storyLevels';
import type { Level } from './engine';
import { boot } from './levels/boot';
import { bootRoute } from './levels/bootRoute';
import type { KeyScript } from './playLevel';

export interface LevelPlan {
  id: LevelId;
  build: (story: StoryLevel) => Level;
  route: () => KeyScript;
}

export const LEVEL_PLANS: readonly LevelPlan[] = [{ id: 'boot', build: boot, route: bootRoute }];

export interface RunLevel {
  story: StoryLevel;
  plan: LevelPlan;
}

export const runLevels = (stories: readonly StoryLevel[]): RunLevel[] => {
  const built = stories.flatMap((story) => {
    const plan = LEVEL_PLANS.find(({ id }) => id === story.id);
    return plan ? [{ story, plan }] : [];
  });
  return built.map(({ story, plan }, index) => ({
    story: { ...story, hud: { number: index + 1, total: built.length } },
    plan,
  }));
};
