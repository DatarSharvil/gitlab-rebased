import { A, B, D, E, synth } from '~/web/index/game/levelSound';
import { note, type RunnerSound, scatter, type Voice } from '~/web/index/game/runnerSound';
import { GATE, GATE_BEAT } from '~/web/index/gateSound';
import type { Gathering } from './runShown';

const BEAT = GATE_BEAT;
const LOADING = BEAT * 8;

/** Work being done in time with the gate: one low synth note on every half beat, its fifth and octave between. */
const working: Voice[] = Array.from({ length: 16 }, (_, i) => ({
  wave: 'square' as const,
  from: (D / 2) * ([1, 1, 1.5, 1, 2, 1, 1.5, 1][i % 8] ?? 1),
  at: i * (BEAT / 2),
  length: 0.15,
  gain: i % 4 ? 0.05 : 0.07,
  soft: 1100,
  attack: 0.004,
  curve: 1.4,
}));

/** Records going by: short coarse ticks on some of the sixteenths, never the same two bars running. */
const records: Voice[] = Array.from({ length: 32 }, (_, i) => i)
  .filter((i) => scatter(i + 3) > 0.45)
  .map((i) => ({
    wave: 'pulse' as const,
    from: [D, E, A, B][Math.floor(scatter(i + 9) * 4)] ?? D,
    at: i * (BEAT / 4),
    length: 0.03,
    gain: 0.025,
    soft: 2400,
    bits: 3,
    curve: 2,
  }));

/** How much of the loading layer plays: quiet in the queue, quieter when the run is held, rising as sets come in. */
export const loadingShare = (gathering: Gathering): number => {
  if (gathering.kind === 'queued') return 0.35;
  if (gathering.kind === 'whole') return 1;
  if (gathering.kind !== 'sets') return 0;
  if (gathering.until !== undefined) return 0.2;
  return Math.round((0.4 + 0.6 * (gathering.of === 0 ? 0 : gathering.done / gathering.of)) * 20) / 20;
};

/** A set fetched sounds higher the further the run has come, eight scale steps from none to all. */
export const setPitch = (done: number, of: number) =>
  note(Math.min(7, Math.floor((8 * done) / Math.max(1, of)))) / note(0);

export const GATE_SOUNDS = {
  ambient: GATE.ambient,
  enter: GATE.enter,
  leaving: GATE.leaving,
  loading: {
    label: 'Gathering',
    volume: 0.5,
    trim: 2.5,
    loop: true,
    seconds: LOADING,
    grid: BEAT,
    fade: 0.8,
    echo: { every: 0.375, keep: 0.3 },
    voices: [
      ...working,
      ...records,
      ...[0, 1, 2, 3].map((i): Voice => ({ wave: 'sine', from: 96, to: 60, at: i, length: 0.2, gain: 0.1, curve: 2 })),
    ],
  },
  set: {
    label: 'A set is fetched',
    volume: 0.4,
    trim: 2.4,
    echo: { every: 0.12, keep: 0.35 },
    voices: [
      ...synth(D, 0, 0.12, 0.1, 2600, 0.004),
      ...synth(D * 1.5, 0.09, 0.3, 0.1, 2600, 0.004),
      { wave: 'noise', from: 3600, to: 2000, length: 0.012, gain: 0.2, bits: 3, curve: 3 },
    ],
  },
  held: {
    label: 'GitLab holds the run',
    volume: 0.4,
    trim: 2.6,
    echo: { every: 0.14, keep: 0.35, times: 4 },
    voices: [...synth(A, 0, 0.22, 0.1, 2000, 0.01), ...synth(E, 0.2, 0.7, 0.1, 1700, 0.02)],
  },
  ready: {
    label: 'The year is gathered',
    volume: 0.6,
    echo: { every: 0.14, keep: 0.4, times: 5 },
    voices: [
      { wave: 'sine', from: 160, to: 55, length: 0.3, gain: 0.5, curve: 1.8 },
      { wave: 'noise', from: 400, to: 5200, length: 0.5, gain: 0.24, soft: 3200, attack: 0.3, curve: 1 },
      ...synth(D, 0, 0.16, 0.09, 2600, 0.004),
      ...synth(E, 0.13, 0.16, 0.09, 2600, 0.004),
      ...synth(A, 0.26, 1.8, 0.1, 2600, 0.004),
      ...[D / 2, A / 2, D, D * 2].flatMap((from) => synth(from, 0.26, 2, 0.05, 1700, 0.05)),
    ],
  },
  stopped: {
    label: 'The run stopped',
    volume: 0.45,
    echo: { every: 0.14, keep: 0.3 },
    voices: [
      ...synth(A / 2, 0, 0.25, 0.12, 1500, 0.01),
      ...synth(E / 2, 0.22, 0.9, 0.12, 1200, 0.02),
      { wave: 'sine', from: 120, to: 50, at: 0.22, length: 0.4, gain: 0.3, curve: 1.6 },
    ],
  },
} satisfies Record<string, RunnerSound>;
