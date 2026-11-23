import type { Play } from '../engine';
import type { KeyScript } from '../playLevel';
import type { FirstLightLevel } from './firstLight';

const TAKE_OFF = 14;
const PILLAR_TAKE_OFF = 36;

export const firstLightRoute = (): KeyScript => (play: Play) => {
  const ch = play.runner;
  const { breaks, pillar } = play.level as FirstLightLevel;
  const before = (x: number, lead: number) => !ch.air && ch.x >= x - lead && ch.x < x;
  return { right: true, jump: breaks.some((gap) => before(gap.x, TAKE_OFF)) || before(pillar.x, PILLAR_TAKE_OFF) };
};
