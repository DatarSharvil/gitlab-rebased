import type { LevelId, StoryContext, StoryLevel } from '../storyLevels';
import type { Level } from './engine';
import { beacons } from './levels/beacons';
import { beaconsRoute } from './levels/beaconsRoute';
import { bigClimb } from './levels/bigClimb';
import { bigClimbRoute } from './levels/bigClimbRoute';
import { boardwalk } from './levels/boardwalk';
import { boardwalkRoute } from './levels/boardwalkRoute';
import { boot } from './levels/boot';
import { bootRoute } from './levels/bootRoute';
import { camp } from './levels/camp';
import { campRoute } from './levels/campRoute';
import { canal } from './levels/canal';
import { canalRoute } from './levels/canalRoute';
import { complex } from './levels/complex';
import { complexRoute } from './levels/complexRoute';
import { duoBay } from './levels/duoBay';
import { duoBayRoute } from './levels/duoBayRoute';
import { firstCommit } from './levels/firstCommit';
import { firstCommitRoute } from './levels/firstCommitRoute';
import { firstLight } from './levels/firstLight';
import { firstLightRoute } from './levels/firstLightRoute';
import { glowWater } from './levels/glowWater';
import { glowWaterRoute } from './levels/glowWaterRoute';
import { stiltVillage } from './levels/stiltVillage';
import { stiltVillageRoute } from './levels/stiltVillageRoute';
import { workshop } from './levels/workshop';
import { yourClass } from './levels/yourClass';
import { yourClassRoute } from './levels/yourClassRoute';
import type { KeyScript } from './playLevel';

export interface LevelPlan {
  id: LevelId;
  build: (story: StoryLevel, context: StoryContext) => Level;
  route: () => KeyScript;
}

export const LEVEL_PLANS: readonly LevelPlan[] = [
  { id: 'boot', build: boot, route: bootRoute },
  { id: 'first-commit', build: firstCommit, route: firstCommitRoute },
  { id: 'boardwalk', build: boardwalk, route: boardwalkRoute },
  { id: 'glow-water', build: glowWater, route: glowWaterRoute },
  { id: 'duo-bay', build: duoBay, route: duoBayRoute },
  { id: 'first-light', build: firstLight, route: firstLightRoute },
  { id: 'camp', build: camp, route: campRoute },
  { id: 'beacons', build: beacons, route: beaconsRoute },
  { id: 'big-climb', build: bigClimb, route: bigClimbRoute },
  { id: 'stilt-village', build: stiltVillage, route: stiltVillageRoute },
  { id: 'complex', build: complex, route: complexRoute },
  { id: 'canal', build: canal, route: canalRoute() },
  { id: 'achievements', build: workshop, route: beaconsRoute },
  { id: 'your-class', build: yourClass, route: yourClassRoute },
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
