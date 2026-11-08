import type { Play } from '../engine';
import type { KeyScript } from '../playLevel';
import type { DuoBayLevel } from './duoBay';

const INCH = 15;

export const duoBayRoute = (): KeyScript => (play: Play) => {
  const { rail, tape, done } = play.level as DuoBayLevel;
  const ch = play.runner;
  const lastLetter = rail.x1 - (2 * (rail.x1 - rail.x0)) / tape.length;
  if (done || ch.x < lastLetter) return { right: true };
  return { right: Math.abs(ch.vx) < INCH };
};
