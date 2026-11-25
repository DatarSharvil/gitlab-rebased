import type { Play } from '../engine';
import { floorBelow } from '../level';
import type { KeyScript } from '../playLevel';

const EDGE = 5;
const LEAP_TO_LEDGE = 40;
const STOPPING = 4;
const LANDING = 14;
const SECOND_JUMP_BELOW = 10;

interface Moves {
  doubles?: boolean;
  glides?: boolean;
}

export const canalRoute =
  ({ doubles = true, glides = true }: Moves = {}): (() => KeyScript) =>
  () => {
    let target = Number.POSITIVE_INFINITY;
    return (play: Play) => {
      const { PY, plats, collectible } = play.level.geometry;
      const ch = play.runner;
      const floorAt = (x: number) => floorBelow(plats, x, PY - 2, PY + 2) !== null;
      if (!ch.air) {
        target = Number.POSITIVE_INFINITY;
        if (collectible && !collectible.got && ch.x >= collectible.x - LEAP_TO_LEDGE && ch.x < collectible.x) {
          target = collectible.x - STOPPING;
          return { right: true, jump: true };
        }
        if (ch.y < PY - 1 || floorAt(ch.x + EDGE)) return { right: true };
        target = Math.min(...plats.filter((p) => p.y === PY && p.x > ch.x).map((p) => p.x)) + LANDING;
        return { right: true, jump: true };
      }
      const right = ch.x < target;
      const over = floorAt(ch.x);
      if (ch.jumps === 1) return { right, jump: doubles && !over && ch.vy > 0 && ch.y > PY - SECOND_JUMP_BELOW };
      return { right, jump: ch.vy < 0 || (glides && !over) };
    };
  };
