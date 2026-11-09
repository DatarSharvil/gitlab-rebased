import { describe, expect, it } from 'vitest';
import { EDGE_CASES, FIXTURES } from '../figureFixtures';
import { beamedOut, createRun, loaderMark, type Run, restartRun, startRun, stepRun } from './run';

const advance = (run: Run, seconds: number, step = 1 / 60) => {
  const events = [];
  for (let t = 0; t < seconds; t += step) events.push(...stepRun(run, step));
  return events;
};

const loaded = (levels = 3, still = false) => {
  const run = createRun({ figures: FIXTURES.guardian.figures, levels, still });
  advance(run, 6);
  return run;
};

describe('the loader', () => {
  it('logs what it reads from the year, with the figures as they land', () => {
    const run = createRun({ figures: FIXTURES.guardian.figures, levels: 1 });
    expect(run.steps.map(({ label }) => label)).toEqual([
      'signing you in',
      'reading merge requests',
      'reading contribution graph',
      'counting reviews given',
      'syncing duo history',
      'mapping projects',
      'plotting monthly load',
      'finding your class',
    ]);
    expect(run.steps.at(-2)?.value).toBe('12 mo');
    expect(run.steps.at(-1)?.value).toBe('sealed');
    expect(run.steps[0]?.value).toBe('ok');
    expect(run.steps[1]?.value).toBe(FIXTURES.guardian.figures.totalMergedMRs.toLocaleString('en-US'));
  });

  it('runs one step at a time, the running step after the finished ones', () => {
    const run = createRun({ figures: FIXTURES.guardian.figures, levels: 1 });
    advance(run, 1.3);
    expect(run.loader.step).toBe(2);
    expect(run.loader.word).toBe('Loading');
  });

  it('reads Ready and offers Start once the year is loaded, and not before', () => {
    const run = createRun({ figures: FIXTURES.guardian.figures, levels: 1 });
    advance(run, 5);
    expect(run.phase).toBe('loading');
    startRun(run);
    expect(run.phase).toBe('loading');
    const events = advance(run, 1);
    expect({ phase: run.phase, word: run.loader.word, events }).toEqual({
      phase: 'ready',
      word: 'Ready',
      events: [{ kind: 'ready' }],
    });
  });

  it('loads in the short path under reduced motion', () => {
    const run = createRun({ figures: FIXTURES.guardian.figures, levels: 1, still: true });
    advance(run, 1.25);
    expect(run.phase).toBe('ready');
  });

  it('logs zero merge requests for a reader who merged nothing', () => {
    const run = createRun({ figures: EDGE_CASES.nothingMerged, levels: 1 });
    expect(run.steps[1]).toEqual({ label: 'reading merge requests', value: '0' });
  });
});

describe('the way in', () => {
  it('gathers the field to a point, then opens onto the first level', () => {
    const run = loaded();
    startRun(run);
    expect({ phase: run.phase, index: run.index }).toEqual({ phase: 'gathering', index: -1 });
    const events = advance(run, 0.9);
    expect({ phase: run.phase, events }).toEqual({ phase: 'opening', events: [{ kind: 'entered', index: 0 }] });
    advance(run, 1.6);
    expect(run.phase).toBe('playing');
  });

  it('keeps the HUD hidden until the field has opened most of the way', () => {
    const run = loaded();
    startRun(run);
    advance(run, 0.9);
    expect(run.chrome).toBe(false);
    advance(run, 0.85);
    expect(run.chrome).toBe(true);
  });

  it('enters the first level at once under reduced motion', () => {
    const run = loaded(3, true);
    expect(startRun(run)).toEqual([{ kind: 'entered', index: 0 }]);
    expect({ phase: run.phase, chrome: run.chrome }).toEqual({ phase: 'playing', chrome: true });
  });
});

describe('the run between levels', () => {
  const playing = (levels = 3, still = false) => {
    const run = loaded(levels, still);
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

describe('loaderMark', () => {
  it('stamps the loader with the run and fiscal year, as the kit does for 2026', () => {
    expect([loaderMark('2026'), loaderMark('2027')]).toEqual(['RB26 · FY26', 'RB27 · FY27']);
  });
});
