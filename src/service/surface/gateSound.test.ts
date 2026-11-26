import { describe, expect, it } from 'vitest';
import { type RunnerSound, renderSound } from '~/web/index/game/runnerSound';
import { GATE } from '~/web/index/gateSound';
import { expectPlayable, expectSeamlessLoop, peakOf } from '~/web/testing/sounds';
import { GATE_SOUNDS, loadingShare } from './gateSound';

const SOUNDS: [string, RunnerSound][] = Object.entries({ ...GATE, ...GATE_SOUNDS });

describe('the sounds of the gate', () => {
  it.each(SOUNDS.filter(([, sound]) => !sound.loop))('%s is audible, never clips and ends in silence', (_, sound) =>
    expectPlayable(sound),
  );

  it.each(SOUNDS.filter(([, sound]) => sound.loop))(
    '%s is audible, never clips and its last sample meets its first',
    (_, sound) => expectSeamlessLoop(sound),
  );

  it('signs in with a sound that is at its loudest in its first fifth of a second, before the page leaves', () => {
    const samples = renderSound(GATE_SOUNDS.enter, 44100);

    expect(peakOf(samples.subarray(0, 44100 / 5))).toBe(peakOf(samples));
  });

  it('loops its loading layer on the gate’s own beat, a quarter of the track', () => {
    const { ambient, loading } = GATE_SOUNDS;

    expect(loading.grid).toBe(ambient.grid);
    expect(ambient.seconds / loading.seconds).toBe(4);
  });

  it('plays the loading layer quietly in the queue, quieter when held, and louder as sets come in', () => {
    expect(loadingShare({ kind: 'rest' })).toBe(0);
    expect(loadingShare({ kind: 'stopped' })).toBe(0);
    expect(loadingShare({ kind: 'queued', position: 3, of: 9 })).toBe(0.35);
    expect(loadingShare({ kind: 'sets', done: 0, of: 9 })).toBe(0.4);
    expect(loadingShare({ kind: 'sets', done: 9, of: 9 })).toBe(1);
    expect(loadingShare({ kind: 'sets', done: 5, of: 9 })).toBeGreaterThan(
      loadingShare({ kind: 'sets', done: 2, of: 9 }),
    );
    expect(loadingShare({ kind: 'sets', done: 5, of: 9, until: '2026-01-01T00:00:00Z' })).toBe(0.2);
    expect(loadingShare({ kind: 'whole', of: 9 })).toBe(1);
  });

  it('shares the gate’s own track, sign-in and leaving sounds with every other page on the gate', () => {
    expect(GATE_SOUNDS.ambient).toBe(GATE.ambient);
    expect(GATE_SOUNDS.enter).toBe(GATE.enter);
    expect(GATE_SOUNDS.leaving).toBe(GATE.leaving);
  });
});
