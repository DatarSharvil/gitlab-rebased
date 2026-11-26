import { expect } from 'vitest';
import { type RunnerSound, renderSound } from '../index/game/runnerSound';

export const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

const rendered = (sound: RunnerSound) => renderSound(sound, sound.rate ?? 44100);

export const expectPlayable = (sound: RunnerSound) => {
  const samples = rendered(sound);

  expect(peakOf(samples)).toBeGreaterThan(0.3);
  expect(peakOf(samples)).toBeLessThanOrEqual(1);
  expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
};

export const expectSeamlessLoop = (sound: RunnerSound) => {
  const samples = rendered(sound);

  expect(peakOf(samples)).toBeGreaterThan(0.1);
  expect(peakOf(samples)).toBeLessThanOrEqual(1);
  expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
};
