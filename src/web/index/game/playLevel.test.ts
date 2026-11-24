import { describe, expect, it } from 'vitest';
import { boot } from './levels/boot';
import { bootRoute } from './levels/bootRoute';
import { atMoment } from './playLevel';

const level = () => boot({ id: 'boot', name: 'Boot' });

describe('atMoment', () => {
  it('opens at arrival with the runner beamed in and standing at the spawn', () => {
    const play = atMoment(level(), 'arrival', bootRoute());
    expect({ beaming: play.tp, x: play.runner.x, done: play.level.done }).toEqual({
      beaming: null,
      x: play.level.geometry.spawn.x,
      done: false,
    });
  });

  it('opens at payoff with the moment landed and the runner still in the level', () => {
    const play = atMoment(level(), 'payoff', bootRoute());
    expect({ done: play.level.done, hidden: play.runner.hidden }).toEqual({ done: true, hidden: false });
  });

  it('opens playable as the runner beams in', () => {
    expect(atMoment(level(), 'playable', bootRoute()).tp).not.toBeNull();
  });

  it.each(['arrival', 'payoff'] as const)('holds no glitch for the one frame a still %s draws', (moment) => {
    expect(atMoment(level(), moment, bootRoute()).glitch).toBe(0);
  });

  it('opens on the same frame every time, so a still shot settles', () => {
    const one = atMoment(level(), 'payoff', bootRoute(), { still: true });
    const two = atMoment(level(), 'payoff', bootRoute(), { still: true });
    expect({ T: two.T, x: two.runner.x, motes: two.level.motes }).toEqual({
      T: one.T,
      x: one.runner.x,
      motes: one.level.motes,
    });
  });
});
