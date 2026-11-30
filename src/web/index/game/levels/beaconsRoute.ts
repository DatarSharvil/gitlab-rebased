import type { KeyScript } from '../playLevel';
import type { BeaconsLevel } from './beacons';

const TAKE_OFF = 40;
const FOOTING = 1;
const EDGE = 6;

type Stone = BeaconsLevel['perch'];

const middle = (stone: Stone) => stone.x + stone.w / 2;

/** Jumps up onto each stump in the way, waits on the perch for the artifact, and walks off the far side of each. */
export const beaconsRoute = (): KeyScript => {
  let target: Stone | null = null;
  return (play) => {
    const { stumps, perch, geometry } = play.level as BeaconsLevel;
    const ch = play.runner;
    if (ch.air) return { right: !target || ch.x < middle(target) };
    const height = geometry.PY - ch.y;
    const on = stumps.find((s) => Math.abs(height - s.h) < FOOTING && ch.x >= s.x - EDGE && ch.x <= s.x + s.w + EDGE);
    const artifact = geometry.collectible;
    if (on === perch && artifact && !artifact.got) return { right: ch.x < artifact.x };
    const next = stumps.find((s) => s !== on && s.x + s.w > ch.x);
    if (next && next.h > height + FOOTING && ch.x >= middle(next) - TAKE_OFF) {
      target = next;
      return { right: ch.x < middle(next), jump: ch.x < middle(next) };
    }
    target = null;
    return { right: true };
  };
};
