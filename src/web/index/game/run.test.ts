import { describe, expect, it } from 'vitest';
import {
  beamedOut,
  createRun,
  pickLevel,
  playFromStart,
  type Run,
  restartRun,
  skipToCard,
  startRun,
  stepRun,
} from './run';

const advance = (run: Run, seconds: number, step = 1 / 60) => {
  const events = [];
  for (let t = 0; t < seconds; t += step) events.push(...stepRun(run, step));
  return events;
};

const created = (levels = 3, still = false) => createRun({ levels, still });

describe('the way in', () => {
  it('opens the field straight onto the first level, with nothing to wait for', () => {
    const run = created();
    expect(startRun(run)).toEqual([{ kind: 'entered', index: 0 }]);
    expect(run.phase).toBe('opening');
    advance(run, 1.6);
    expect(run.phase).toBe('playing');
  });

  it('keeps the HUD hidden until the field has opened most of the way', () => {
    const run = created();
    startRun(run);
    advance(run, 0.7);
    expect(run.chrome).toBe(false);
    advance(run, 0.15);
    expect(run.chrome).toBe(true);
  });

  it('enters the first level at once under reduced motion', () => {
    const run = created(3, true);
    expect(startRun(run)).toEqual([{ kind: 'entered', index: 0 }]);
    expect({ phase: run.phase, chrome: run.chrome }).toEqual({ phase: 'playing', chrome: true });
  });

  it('opens once, however often it is asked', () => {
    const run = created();
    startRun(run);
    expect(startRun(run)).toEqual([]);
  });
});

describe('the start screen', () => {
  const waiting = (levels = 4, still = false) => {
    const run = createRun({ levels, still, startScreen: true });
    startRun(run);
    advance(run, 1.6);
    return run;
  };

  it('pauses on the first level once the field has opened, and waits there', () => {
    const run = waiting();
    expect(advance(run, 30)).toEqual([]);
    expect({ phase: run.phase, index: run.index }).toEqual({ phase: 'start', index: 0 });
  });

  it('shows at once under reduced motion', () => {
    const run = createRun({ levels: 4, still: true, startScreen: true });
    startRun(run);
    expect(run.phase).toBe('start');
  });

  it('plays on from the first level without entering it again', () => {
    const run = waiting();
    expect(playFromStart(run)).toEqual([]);
    expect({ phase: run.phase, index: run.index }).toEqual({ phase: 'playing', index: 0 });
  });

  it('wipes to a picked level, then carries on in order', () => {
    const run = waiting();
    pickLevel(run, 2);
    expect(run.wipe?.to).toBe(2);
    expect(advance(run, 3)).toEqual([{ kind: 'entered', index: 2 }]);
    beamedOut(run);
    expect(advance(run, 3)).toEqual([{ kind: 'entered', index: 3 }]);
  });

  it('plays on when the first level is picked', () => {
    const run = waiting();
    expect(pickLevel(run, 0)).toEqual([]);
    expect({ phase: run.phase, wipe: run.wipe }).toEqual({ phase: 'playing', wipe: null });
  });

  it('skips to the end screen without the finale', () => {
    const run = waiting();
    expect(skipToCard(run)).toEqual([{ kind: 'ended' }]);
    expect(run.phase).toBe('ended');
  });

  it('skips to the end screen from the opening, the way a link to the card does', () => {
    const run = createRun({ levels: 4, startScreen: true });
    startRun(run);
    expect(skipToCard(run)).toEqual([{ kind: 'ended' }]);
  });

  it('takes no choice once it has left', () => {
    const run = waiting();
    playFromStart(run);
    expect([pickLevel(run, 2), skipToCard(run)]).toEqual([[], []]);
    expect(run.phase).toBe('playing');
  });

  it('is skipped by running again, straight onto the first level', () => {
    const run = waiting();
    skipToCard(run);
    expect(restartRun(run)).toEqual([{ kind: 'entered', index: 0 }]);
    expect(run.phase).toBe('playing');
  });
});

describe('the way in from the loader', () => {
  const flying = (still = false) => {
    const run = createRun({ levels: 4, still, startScreen: true, flyIn: true });
    startRun(run);
    return run;
  };

  it('enters the first level once the blocks have arrived, then opens onto the start screen', () => {
    const run = flying();
    expect(advance(run, 0.8)).toEqual([]);
    expect(run.phase).toBe('flying');
    expect(advance(run, 0.1)).toEqual([{ kind: 'entered', index: 0 }]);
    expect(run.phase).toBe('opening');
    advance(run, 1.5);
    expect(run.phase).toBe('start');
  });

  it('goes straight to the start screen under reduced motion', () => {
    expect(flying(true).phase).toBe('start');
  });

  it('skips to the card from the fly-in, and runs again from the first level', () => {
    const run = flying();
    expect(skipToCard(run)).toEqual([{ kind: 'ended' }]);
    expect(restartRun(run)).toEqual([{ kind: 'entered', index: 0 }]);
  });
});

describe('the run between levels', () => {
  const playing = (levels = 3, still = false) => {
    const run = created(levels, still);
    startRun(run);
    advance(run, 3);
    return run;
  };

  it('wipes to the next level, showing its card while the field covers the screen', () => {
    const run = playing();
    beamedOut(run);
    expect(run.phase).toBe('wiping');
    advance(run, 0.6);
    expect(run.wipe?.card).toBe(true);
    const events = advance(run, 0.9);
    expect({ index: run.index, events }).toEqual({ index: 1, events: [{ kind: 'entered', index: 1 }] });
    advance(run, 1);
    expect(run.wipe?.card).toBe(false);
    advance(run, 0.5);
    expect({ phase: run.phase, wipe: run.wipe }).toEqual({ phase: 'playing', wipe: null });
  });

  it('names the card after the level it leads to', () => {
    const run = playing(2);
    beamedOut(run);
    expect(run.wipe?.to).toBe(1);
  });

  it('gathers the last level to a point instead of the curtain, then opens the end screen', () => {
    const run = playing(1);
    beamedOut(run);
    expect({ phase: run.phase, wipe: run.wipe }).toEqual({ phase: 'finale', wipe: null });
    expect(advance(run, 1.4)).toEqual([]);
    const events = advance(run, 0.1);
    expect({ phase: run.phase, events }).toEqual({ phase: 'ended', events: [{ kind: 'ended' }] });
  });

  it('opens the end screen at once from the last level under reduced motion', () => {
    const run = playing(1, true);
    expect(beamedOut(run)).toEqual([{ kind: 'ended' }]);
    expect(run.phase).toBe('ended');
  });

  it('wipes in the short path under reduced motion', () => {
    const run = playing(2, true);
    beamedOut(run);
    advance(run, 1.25);
    expect({ phase: run.phase, index: run.index }).toEqual({ phase: 'playing', index: 1 });
  });

  it('ignores a second beam-out while a wipe is running', () => {
    const run = playing(3);
    beamedOut(run);
    advance(run, 0.2);
    beamedOut(run);
    advance(run, 3);
    expect(run.index).toBe(1);
  });

  it('wipes on from a level beamed out of while the field is still clearing off it', () => {
    const run = playing(3, true);
    beamedOut(run);
    const entered = advance(run, 0.7);
    expect({ events: entered, phase: run.phase }).toEqual({
      events: [{ kind: 'entered', index: 1 }],
      phase: 'wiping',
    });
    beamedOut(run);
    advance(run, 3);
    expect({ index: run.index, phase: run.phase }).toEqual({ index: 2, phase: 'playing' });
  });

  it('restarts the run from the first level, mid-wipe or from the end screen', () => {
    const run = playing(2);
    beamedOut(run);
    advance(run, 1.5);
    expect(restartRun(run)).toEqual([{ kind: 'entered', index: 0 }]);
    expect({ phase: run.phase, index: run.index, wipe: run.wipe }).toEqual({ phase: 'playing', index: 0, wipe: null });
  });
});
