import type { LevelId, StoryContext, StoryLevel } from '../storyLevels';
import type { Declared } from './engine';
import { beacons } from './levels/beacons';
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
import { studio } from './levels/studio';
import { walkRoute } from './levels/walkRoute';
import { workshop } from './levels/workshop';
import { yourClass } from './levels/yourClass';
import { yourClassRoute } from './levels/yourClassRoute';
import type { KeyScript } from './playLevel';

interface LevelPlan {
  build: (story: StoryLevel, context: StoryContext) => Declared;
  route: () => KeyScript;
}

export const LEVEL_PLANS: Record<LevelId, LevelPlan> = {
  boot: { build: boot, route: bootRoute },
  'first-commit': { build: firstCommit, route: firstCommitRoute },
  boardwalk: { build: boardwalk, route: boardwalkRoute },
  studio: { build: studio, route: walkRoute },
  'glow-water': { build: glowWater, route: glowWaterRoute },
  'duo-bay': { build: duoBay, route: duoBayRoute },
  'first-light': { build: firstLight, route: firstLightRoute },
  camp: { build: camp, route: campRoute },
  beacons: { build: beacons, route: walkRoute },
  'big-climb': { build: bigClimb, route: bigClimbRoute },
  'stilt-village': { build: stiltVillage, route: stiltVillageRoute },
  complex: { build: complex, route: walkRoute },
  canal: { build: canal, route: canalRoute() },
  achievements: { build: workshop, route: walkRoute },
  'your-class': { build: yourClass, route: yourClassRoute },
};

export const runKitsOf = (levels: readonly StoryLevel[], context: StoryContext): number[] =>
  levels.map((story) => LEVEL_PLANS[story.id].build(story, context).kitId);
