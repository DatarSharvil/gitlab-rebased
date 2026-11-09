import type { Play } from '../engine';
import type { KeyScript } from '../playLevel';
import type { YourClassLevel } from './yourClass';

export const yourClassRoute = (): KeyScript => (play: Play) => {
  const { done, plinth } = play.level as YourClassLevel;
  return { right: done || play.runner.x < plinth.x };
};
