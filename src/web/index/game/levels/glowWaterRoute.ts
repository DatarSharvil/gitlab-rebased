import type { Play } from '../engine';
import type { KeyScript } from '../playLevel';
import type { GlowLevel } from './glowWater';

const LEDGE_RUN_UP = 52;
const BREAK_RUN_UP = 10;

export const glowWaterRoute = (): KeyScript => (play: Play) => {
  const { breaks, ledge } = play.level as GlowLevel;
  const ch = play.runner;
  const grounded = !ch.air;
  const before = (x: number, lead: number) => grounded && ch.x >= x - lead && ch.x < x;
  const takeoff = ledge.x + ledge.w / 2 - LEDGE_RUN_UP;
  if (breaks.some((gap) => before(gap.x, BREAK_RUN_UP)) || before(takeoff, 6)) return { right: true, jump: true };
  return { right: true };
};
