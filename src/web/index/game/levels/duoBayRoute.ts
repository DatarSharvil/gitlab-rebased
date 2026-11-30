import type { Play } from '../engine';
import type { KeyScript } from '../playLevel';
import type { DuoBayLevel } from './duoBay';

const INCH = 15;
const REACH = 12;
const UNDER = 6;

/** Stops under the Tape reel to jump for it, then walks the tape and inches over its last letter. */
export const duoBayRoute = (): KeyScript => (play: Play) => {
  const { rail, tape, done, geometry } = play.level as DuoBayLevel;
  const ch = play.runner;
  const reel = geometry.collectible;
  const dx = reel && !reel.got ? reel.x - ch.x : Number.POSITIVE_INFINITY;
  if (Math.abs(dx) < REACH) return { right: dx > 1, left: dx < -1, jump: !ch.air && Math.abs(dx) < UNDER };
  const lastLetter = rail.x1 - (2 * (rail.x1 - rail.x0)) / tape.length;
  if (done || ch.x < lastLetter) return { right: true };
  return { right: Math.abs(ch.vx) < INCH };
};
