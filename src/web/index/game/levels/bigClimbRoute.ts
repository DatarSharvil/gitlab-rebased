import type { Play } from '../engine';
import type { KeyScript } from '../playLevel';
import type { BigClimbLevel } from './bigClimb';

const REACH = 50;
const CENTRED = 6;

interface Step {
  x: number;
  w: number;
  y: number;
}

export const liftRoute = (): KeyScript => (play: Play) => {
  const { summit } = play.level as BigClimbLevel;
  const { pad } = play.level.geometry;
  if (play.runner.y > summit.y) return { right: true };
  return { left: play.runner.x > pad.x + pad.w / 2 + 8 };
};

export const bigClimbRoute = (): KeyScript => {
  let k = 0;
  return (play: Play) => {
    const level = play.level as BigClimbLevel;
    const { stones, ledge, summit, peak } = level;
    const { pad } = level.geometry;
    const steps: Step[] = [
      ...stones.slice(0, 9).map(({ plat }) => plat),
      ledge,
      ...stones.slice(9).map(({ plat }) => plat),
      { x: summit.x - 10, w: summit.w + 10, y: summit.y },
      pad,
    ];
    const ch = play.runner;
    const step = steps[Math.min(k, steps.length - 1)] as Step;
    const dx = step.x + step.w / 2 - ch.x;
    const on = !ch.air && Math.abs(ch.y - step.y) < 1 && ch.x >= step.x && ch.x <= step.x + step.w;
    if (on && step === pad) return {};
    if (on && step === peak.plat && !level.done) return {};
    if (on && Math.abs(dx) < CENTRED) {
      k++;
      return {};
    }
    const toward = Math.abs(dx) > 3 ? { right: dx > 0, left: dx < 0 } : {};
    const climb = !ch.air && step.y < ch.y - 2 && Math.abs(dx) < REACH;
    const reachUp = !!ch.air && ch.vy > 0 && ch.y > step.y - 1 && ch.jumps < 2 && Math.abs(dx) > 4;
    return { ...toward, jump: climb || reachUp };
  };
};
