import type { Play } from '../engine';
import type { KeyScript } from '../playLevel';
import type { BootLevel } from './boot';

const NEAR_APEX = -30;

export const bootRoute = (): KeyScript => {
  let gliding = false;
  return (play: Play) => {
    const { outcrop, shelf, pit } = (play.level as BootLevel).stations;
    const ch = play.runner;
    const grounded = !ch.air;
    const apex = !!ch.air && ch.jumps === 1 && ch.vy > NEAR_APEX;
    if (gliding) {
      if (grounded && ch.x > pit.x + pit.w) gliding = false;
      else return { right: true, jump: ch.jumps >= 2 || apex };
    }
    const before = (x: number, lead: number) => grounded && ch.x >= x - lead && ch.x < x;
    if (before(outcrop.x, 30) || before(shelf.x, 40)) return { right: true, jump: true };
    if (apex && ch.x > shelf.x - 40 && ch.x < shelf.x + shelf.w) return { right: true, jump: true };
    if (before(pit.x, 8)) {
      gliding = true;
      return { right: true, jump: true };
    }
    return { right: true };
  };
};
