import { drawPlay, surfaceFor } from '../index/game/draw';
import { createPlay, type Level, type Play } from '../index/game/engine';
import { driven, type KeyScript } from '../index/game/playLevel';
import { recordingCanvasOf } from './recordingCanvas';

export const drawnRun = (level: Level, route: KeyScript, seconds: number): { play: Play; builds: number } => {
  const play = createPlay(level);
  const surface = surfaceFor(recordingCanvasOf(480, 300), recordingCanvasOf, 480, 300);
  let builds = 0;
  const build = play.level.build;
  play.level.build = (...args) => {
    builds++;
    return build(...args);
  };
  driven(
    play,
    (now) => {
      drawPlay(surface, now);
      return route(now);
    },
    seconds,
  );
  return { play, builds };
};
