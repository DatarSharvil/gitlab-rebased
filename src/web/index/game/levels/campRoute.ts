import type { Play } from '../engine';
import type { KeyScript } from '../playLevel';
import type { CampLevel } from './camp';

const NEAR_APEX = -30;

export const campRoute = (): KeyScript => (play: Play) => {
  const { hut, fire } = play.level as CampLevel;
  const ch = play.runner;
  const grounded = !ch.air;
  const apex = !!ch.air && ch.jumps === 1 && ch.vy > NEAR_APEX;
  if (fire.on && grounded && ch.x >= hut.x - 24 && ch.x < hut.x) return { right: true, jump: true };
  if (apex && ch.x < hut.x + hut.w) return { right: true, jump: true };
  return { right: true };
};
