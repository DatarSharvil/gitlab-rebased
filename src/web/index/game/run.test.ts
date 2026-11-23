import { describe, expect, it } from 'vitest';
import {
  backToStart,
  beamedOut,
  COLLAPSE,
  createRun,
  openMenu,
  pickLevel,
  type Run,
  restartRun,
  resumeLevel,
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
    return run;
  };

  it('comes first, before any level is entered, and waits there', () => {
    const run = waiting();
    expect(advance(run, 30)).toEqual([]);
    expect({ phase: run.phase, index: run.index }).toEqual({ phase: 'start', index: -1 });
  });

  it('flies into the first level on Start, enters it as the blocks arrive, and opens onto it', () => {
    const run = waiting();
    expect(pickLevel(run, 0)).toEqual([]);
    expect(advance(run, 0.8)).toEqual([]);
    expect(run.phase).toBe('flying');
    expect(advance(run, 0.1)).toEqual([{ kind: 'entered', index: 0 }]);
    expect(run.phase).toBe('opening');
    advance(run, 1.5);
    expect(run.phase).toBe('playing');
  });

  it('enters the first level at once on Start under reduced motion', () => {
    const run = waiting(4, true);
    expect(pickLevel(run, 0)).toEqual([{ kind: 'entered', index: 0 }]);
    expect({ phase: run.phase, chrome: run.chrome }).toEqual({ phase: 'playing', chrome: true });
  });

  it('flies into a picked level, then carries on in order', () => {
    const run = waiting();
    expect(pickLevel(run, 2)).toEqual([]);
    expect(advance(run, 0.9)).toEqual([{ kind: 'entered', index: 2 }]);
    advance(run, 1.5);
    beamedOut(run);
    expect(advance(run, 3)).toEqual([{ kind: 'entered', index: 3 }]);
  });

  it('streams into the card through the finale, entering no level', () => {
    const run = waiting();
    expect(skipToCard(run)).toEqual([]);
    expect(run.phase).toBe('finale');
    expect(advance(run, 1.5)).toEqual([{ kind: 'ended' }]);
    expect({ phase: run.phase, index: run.index }).toEqual({ phase: 'ended', index: -1 });
  });

  it('opens the card at once under reduced motion', () => {
    const run = waiting(4, true);
    expect(skipToCard(run)).toEqual([{ kind: 'ended' }]);
  });

  it('takes no choice once it has left', () => {
    const run = waiting();
    pickLevel(run, 0);
    expect([pickLevel(run, 2), skipToCard(run), pickLevel(run, 0)]).toEqual([[], [], []]);
    expect(run.phase).toBe('flying');
  });
});

describe('the way in from the loader', () => {
  it('skips the start screen and opens straight onto the first level', () => {
    const run = createRun({ levels: 4, startScreen: true, straightIn: true });
    expect(startRun(run)).toEqual([{ kind: 'entered', index: 0 }]);
    expect(run.phase).toBe('opening');
    advance(run, 1.6);
    expect(run.phase).toBe('playing');
  });

  it('still goes back to the start screen from the card', () => {
    const run = createRun({ levels: 1, still: true, startScreen: true, straightIn: true });
    startRun(run);
    beamedOut(run);
    backToStart(run);
    expect(run.phase).toBe('start');
  });
});

describe('the menu inside a level', () => {
  const playing = (still = false) => {
    const run = createRun({ levels: 4, still, startScreen: true });
    pickLevel(run, 1);
    advance(run, 3);
    return run;
  };

  it('closes the field onto the runner and pauses on the menu, the level still entered', () => {
    const run = playing();
    expect(openMenu(run)).toEqual([]);
    expect(run.phase).toBe('closing');
    expect(advance(run, 0.9)).toEqual([]);
    expect({ phase: run.phase, index: run.index, chrome: run.chrome }).toEqual({
      phase: 'start',
      index: 1,
      chrome: false,
    });
  });

  it('pauses on the menu at once under reduced motion', () => {
    const run = playing(true);
    openMenu(run);
    expect({ phase: run.phase, index: run.index }).toEqual({ phase: 'start', index: 1 });
  });

  it('opens only from a level being played, and only where the run has a start screen', () => {
    const wiping = playing();
    beamedOut(wiping);
    const opening = createRun({ levels: 4, startScreen: true, straightIn: true });
    startRun(opening);
    const without = createRun({ levels: 4 });
    startRun(without);
    advance(without, 3);
    expect([openMenu(wiping), openMenu(opening), openMenu(without)]).toEqual([[], [], []]);
    expect([wiping.phase, opening.phase, without.phase]).toEqual(['wiping', 'opening', 'playing']);
  });

  it('flies back into the paused level on Continue, entering nothing, and plays on where it was', () => {
    const run = playing();
    openMenu(run);
    advance(run, 0.9);
    expect(resumeLevel(run)).toEqual([]);
    expect(run.phase).toBe('flying');
    expect(advance(run, 0.9)).toEqual([]);
    expect(run.phase).toBe('opening');
    advance(run, 1.5);
    expect({ phase: run.phase, index: run.index, held: run.held }).toEqual({
      phase: 'playing',
      index: 1,
      held: false,
    });
  });

  it('leaves the paused level behind for Restart, a picked level or the card', () => {
    const restarted = playing();
    openMenu(restarted);
    advance(restarted, 0.9);
    pickLevel(restarted, 0);
    expect(advance(restarted, 0.9)).toEqual([{ kind: 'entered', index: 0 }]);
    const picked = playing(true);
    openMenu(picked);
    expect(pickLevel(picked, 3)).toEqual([{ kind: 'entered', index: 3 }]);
    const carded = playing();
    openMenu(carded);
    advance(carded, 0.9);
    skipToCard(carded);
    expect(advance(carded, 1.5)).toEqual([{ kind: 'ended' }]);
    expect([restarted.held, picked.held, carded.held]).toEqual([false, false, false]);
  });

  it('has nothing to continue on a start screen no level was paused under', () => {
    const run = createRun({ levels: 4, startScreen: true });
    expect(resumeLevel(run)).toEqual([]);
    expect(run.phase).toBe('start');
  });

  it('plays on at once on Continue under reduced motion', () => {
    const run = playing(true);
    openMenu(run);
    expect(resumeLevel(run)).toEqual([]);
    expect({ phase: run.phase, chrome: run.chrome, held: run.held }).toEqual({
      phase: 'playing',
      chrome: true,
      held: false,
    });
  });
});

describe('the way back from the card', () => {
  it('collapses the card, streams back to the start screen, and Start flies into the first level again', () => {
    const run = createRun({ levels: 4, startScreen: true });
    skipToCard(run);
    advance(run, 1.5);
    expect(backToStart(run)).toEqual([]);
    expect(run.phase).toBe('collapsing');
    advance(run, COLLAPSE);
    expect(run.phase).toBe('returning');
    expect(advance(run, 0.9)).toEqual([]);
    expect({ phase: run.phase, index: run.index }).toEqual({ phase: 'start', index: -1 });
    pickLevel(run, 0);
    expect(advance(run, 0.9)).toEqual([{ kind: 'entered', index: 0 }]);
  });

  it('is at the start screen at once under reduced motion', () => {
    const run = createRun({ levels: 4, still: true, startScreen: true });
    skipToCard(run);
    backToStart(run);
    expect(run.phase).toBe('start');
  });

  it('goes back from a card the run played to as well', () => {
    const run = createRun({ levels: 1, startScreen: true });
    pickLevel(run, 0);
    advance(run, 3);
    beamedOut(run);
    advance(run, 1.5);
    backToStart(run);
    advance(run, COLLAPSE + 0.9);
    expect({ phase: run.phase, index: run.index }).toEqual({ phase: 'start', index: -1 });
  });

  it('runs again from the first level where the run has no start screen', () => {
    const run = createRun({ levels: 1 });
    startRun(run);
    advance(run, 3);
    beamedOut(run);
    advance(run, 1.5);
    expect(backToStart(run)).toEqual([{ kind: 'entered', index: 0 }]);
    expect(run.phase).toBe('playing');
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
