import { describe, expect, it } from 'vitest';
import { recordingCanvas } from '../../testing/recordingCanvas';
import { drawPlay, surfaceFor } from './draw';
import { createPlay } from './engine';
import { boot } from './levels/boot';
import { bootRoute } from './levels/bootRoute';
import { driven } from './playLevel';

const canvasOf = (width: number, height: number) => recordingCanvas(width, height).canvas;

describe('drawPlay', () => {
  it('draws every moment of a run through Boot, the room built once', () => {
    const play = createPlay(boot({ id: 'boot', name: 'Boot' }));
    const surface = surfaceFor(canvasOf(480, 300), canvasOf, 480, 300);
    const route = bootRoute();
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
      40,
    );

    expect(play.beamedOut).toBe(true);
    expect(builds).toBe(1);
  });
});
