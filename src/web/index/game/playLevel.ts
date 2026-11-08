import {
  createPlay,
  type Keys,
  type Level,
  type Play,
  type PlayOptions,
  pressJump,
  restart,
  skip,
  stepPlay,
} from './engine';

export interface Held extends Keys {
  skip: boolean;
  restart: boolean;
}

export type KeyScript = (play: Play) => Partial<Held>;

export const STEP = 1 / 60;

export const driven = (play: Play, keys: KeyScript, seconds: number, until?: (play: Play) => boolean) => {
  let last: Partial<Held> = {};
  for (let t = 0; t < seconds && !until?.(play); t += STEP) {
    const now = keys(play);
    if (now.restart && !last.restart) restart(play);
    if (now.skip && !last.skip) skip(play);
    play.held = { left: !!now.left, right: !!now.right, jump: !!now.jump };
    if (now.jump && !last.jump) pressJump(play);
    last = now;
    if (play.beamedOut) continue;
    stepPlay(play, STEP);
  }
  return play;
};

export const playLevel = (level: Level, keys: KeyScript, seconds: number, options: PlayOptions = {}): Play =>
  driven(createPlay(level, options), keys, seconds);
