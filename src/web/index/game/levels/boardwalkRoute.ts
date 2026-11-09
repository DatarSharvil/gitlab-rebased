import type { Play } from '../engine';
import { floorBelow } from '../level';
import type { KeyScript } from '../playLevel';

const LOOK_AHEAD = 14;
const LEAP_TO_LEDGE = 40;
const STOPPING = 4;

const footingAcross = (play: Play, gap: number) => {
  const { PY, plats } = play.level.geometry;
  return Math.min(...plats.filter((p) => p.y === PY && p.x - 4 > gap).map((p) => p.x));
};

export const boardwalkRoute = (): KeyScript => {
  let target = Number.POSITIVE_INFINITY;
  return (play: Play) => {
    const { PY, plats, collectible } = play.level.geometry;
    const ch = play.runner;
    const gapAhead = floorBelow(plats, ch.x + LOOK_AHEAD, PY - 2, PY + 2) === null;
    const leap = () => {
      target = footingAcross(play, ch.x + LOOK_AHEAD) - STOPPING;
      return { right: true, jump: true };
    };
    if (ch.air) return ch.jumps === 0 && gapAhead ? leap() : { right: ch.x < target };
    target = Number.POSITIVE_INFINITY;
    if (collectible && !collectible.got && ch.x >= collectible.x - LEAP_TO_LEDGE && ch.x < collectible.x) {
      target = collectible.x - STOPPING;
      return { right: true, jump: true };
    }
    return gapAhead ? leap() : { right: true };
  };
};
