import type { Play } from '../engine';
import type { KeyScript } from '../playLevel';
import type { FirstCommitLevel } from './firstCommit';

export const firstCommitRoute = (): KeyScript => (play: Play) => {
  const { outcrop, ledge } = (play.level as FirstCommitLevel).stations;
  const ch = play.runner;
  const before = (x: number, lead: number) => !ch.air && ch.x >= x - lead && ch.x < x;
  return { right: true, jump: before(outcrop.x, 30) || before(ledge.x, 24) };
};
