import { drawPlay, surfaceFor } from '../index/game/draw';
import { createPlay, type Declared, type Play } from '../index/game/engine';
import { driven, type KeyScript } from '../index/game/playLevel';
import { recordingCanvasOf } from './recordingCanvas';

const DRAWN_EVERY = 4;

export const drawnRun = (level: Declared, route: KeyScript, seconds: number): { play: Play; builds: number } => {
  const play = createPlay(level);
  const surface = surfaceFor(recordingCanvasOf(480, 300), recordingCanvasOf, 480, 300);
  let builds = 0;
  let steps = 0;
  const build = play.level.build;
  play.level.build = (...args) => {
    builds++;
    return build(...args);
  };
  driven(
    play,
    (now) => {
      if (steps++ % DRAWN_EVERY === 0) drawPlay(surface, now);
      return route(now);
    },
    seconds,
    (now) => now.beamedOut,
  );
  drawPlay(surface, play);
  return { play, builds };
};
