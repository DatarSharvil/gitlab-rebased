import type { Play } from '../engine';
import type { KeyScript } from '../playLevel';

const TAKE_OFF = 14;
const UNDER_ROOF = 6;

export const stiltVillageRoute = (): KeyScript => (play: Play) => {
  const ch = play.runner;
  const { plats, pad, art } = play.level.geometry;
  if (art && !art.got && Math.abs(ch.x - art.x) < UNDER_ROOF * 2)
    return { right: ch.x < art.x, jump: !ch.air && Math.abs(ch.x - art.x) < UNDER_ROOF };
  const deck = plats.find((p) => p.g && ch.x >= p.x && ch.x <= p.x + p.w);
  const atGap = !!deck && deck.x + deck.w < pad.x && ch.x >= deck.x + deck.w - TAKE_OFF;
  return { right: true, jump: !ch.air && atGap };
};
