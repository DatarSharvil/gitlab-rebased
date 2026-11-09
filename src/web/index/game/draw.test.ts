import { describe, expect, it } from 'vitest';
import { drawnRun } from '../../testing/drawnRun';
import { boot } from './levels/boot';
import { bootRoute } from './levels/bootRoute';

describe('drawPlay', () => {
  it('draws every moment of a run through Boot, built once', () => {
    const { play, builds } = drawnRun(boot({ id: 'boot', name: 'Boot' }), bootRoute(), 40);

    expect({ beamedOut: play.beamedOut, builds }).toEqual({ beamedOut: true, builds: 1 });
  });
});
