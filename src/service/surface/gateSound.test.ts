import { describe, expect, it } from 'vitest';
import { renderSound } from '~/web/index/game/runnerSound';
import { GATE } from '~/web/index/gateSound';
import { GATE_SOUNDS, loadingShare, setPitch } from './gateSound';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('the sounds of the gate', () => {
  it('loops its track every sixteen seconds, its last sample meeting its first', () => {
    const { ambient } = GATE_SOUNDS;
    const samples = renderSound(ambient, ambient.rate);

    expect(samples.length).toBe(16 * ambient.rate);
    expect(peakOf(samples)).toBeGreaterThan(0.1);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it('signs in with a sound that is at its loudest in its first fifth of a second, before the page leaves', () => {
    const samples = renderSound(GATE_SOUNDS.enter, 44100);
    const early = peakOf(samples.subarray(0, 44100 / 5));

    expect(early).toBeGreaterThan(0.3);
    expect(early).toBe(peakOf(samples));
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
  });

  it('loops its loading layer every four seconds on the gate’s own beat, a quarter of the track', () => {
    const { ambient, loading } = GATE_SOUNDS;
    const samples = renderSound(loading, 44100);

    expect(samples.length).toBe(4 * 44100);
    expect(loading.grid).toBe(ambient.grid);
    expect(ambient.seconds / loading.seconds).toBe(4);
    expect(peakOf(samples)).toBeGreaterThan(0.1);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it.each(['set', 'held', 'ready', 'stopped', 'leaving'] as const)(
    '%s is audible, never clips and ends in silence',
    (name) => {
      const samples = renderSound(GATE_SOUNDS[name], 44100);

      expect(peakOf(samples)).toBeGreaterThan(0.3);
      expect(peakOf(samples)).toBeLessThanOrEqual(1);
      expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
    },
  );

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

  it('raises each set fetched through eight scale steps, however many sets there are', () => {
    expect(setPitch(0, 9)).toBe(1);
    expect(setPitch(9, 9)).toBe(setPitch(8, 8));
    expect(setPitch(6, 9)).toBeGreaterThan(setPitch(3, 9));
    expect(setPitch(1, 0)).toBe(setPitch(40, 3));
  });

  it.each(['moved', 'opened', 'shut'] as const)(
    '%s, heard on every menu, is audible, never clips and ends in silence',
    (name) => {
      const samples = renderSound(GATE[name], 44100);

      expect(peakOf(samples)).toBeGreaterThan(0.3);
      expect(peakOf(samples)).toBeLessThanOrEqual(1);
      expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
    },
  );

  it('shares the gate’s own track, sign-in and leaving sounds with every other page on the gate', () => {
    expect(GATE_SOUNDS.ambient).toBe(GATE.ambient);
    expect(GATE_SOUNDS.enter).toBe(GATE.enter);
    expect(GATE_SOUNDS.leaving).toBe(GATE.leaving);
  });
});
