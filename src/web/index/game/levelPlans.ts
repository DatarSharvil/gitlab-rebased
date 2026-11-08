import type { StoryContext } from '../storyFrames';
import type { LevelId, StoryLevel } from '../storyLevels';
import type { Level } from './engine';
import { boot } from './levels/boot';
import { bootRoute } from './levels/bootRoute';
import { duoBay } from './levels/duoBay';
import { duoBayRoute } from './levels/duoBayRoute';
import { firstCommit } from './levels/firstCommit';
import { firstCommitRoute } from './levels/firstCommitRoute';
import { firstLight } from './levels/firstLight';
import { firstLightRoute } from './levels/firstLightRoute';
import { stiltVillage } from './levels/stiltVillage';
import { stiltVillageRoute } from './levels/stiltVillageRoute';
import type { KeyScript } from './playLevel';

export interface LevelPlan {
  id: LevelId;
  build: (story: StoryLevel, context: StoryContext) => Level;
  route: () => KeyScript;
}

export const LEVEL_PLANS: readonly LevelPlan[] = [
  { id: 'boot', build: boot, route: bootRoute },
  { id: 'first-commit', build: firstCommit, route: firstCommitRoute },
  { id: 'duo-bay', build: duoBay, route: duoBayRoute },
  { id: 'first-light', build: firstLight, route: firstLightRoute },
  { id: 'stilt-village', build: stiltVillage, route: stiltVillageRoute },
];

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
