import type { Play } from '../engine';
import type { KeyScript } from '../playLevel';
import type { FirstLightLevel } from './firstLight';

const TAKE_OFF = 14;

export const firstLightRoute = (): KeyScript => (play: Play) => {
  const ch = play.runner;
  const { breaks } = play.level as FirstLightLevel;
  const atEdge = breaks.some((gap) => ch.x >= gap.x - TAKE_OFF && ch.x < gap.x);
  return { right: true, jump: !ch.air && atEdge };
};
