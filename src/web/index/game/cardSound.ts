import { A, B, D, E } from './levelSound';
import { note, type RunnerSound, type Voice } from './runnerSound';

const CHATTER = [D, A, E, B, D * 2, A];

/** The encoder writing a level's name: six quick coarse notes, a twentieth of a second apart. */
const encoding: Voice[] = CHATTER.map((from, i) => ({
  wave: 'pulse' as const,
  from,
  at: i * 0.05,
  length: 0.04,
  gain: 0.2,
  soft: 2200,
  bits: 3,
  curve: 2,
}));

/** A warm note with a soft start: the level's name, landed. */
const landed = (from: number, at: number, gain: number): Voice[] => [
  { wave: 'triangle', from, at, length: 0.9, gain, soft: 900, attack: 0.03, curve: 1.6 },
  { wave: 'sine', from: from / 2, at, length: 0.8, gain: gain * 0.6, attack: 0.03, curve: 1.6 },
];

/** A card sounds higher the further the run has come, eight scale steps from its first level to its last. */
export const cardPitch = (index: number, levels: number) =>
  note(Math.min(7, Math.floor((8 * Math.max(0, index)) / Math.max(1, levels)))) / note(0);

export const CARD_SOUNDS = {
  wipeIn: {
    label: 'The wipe closes',
    volume: 0.5,
    voices: [
      { wave: 'noise', from: 500, to: 4200, length: 0.5, gain: 0.45, soft: 3000, bits: 3, attack: 0.3, curve: 0.9 },
      { wave: 'sine', from: 70, to: 115, length: 0.5, gain: 0.3, attack: 0.3, curve: 0.9 },
    ],
  },
  card: {
    label: 'The level card',
    volume: 0.45,
    echo: { every: 0.11, keep: 0.3 },
    voices: [
      ...encoding,
      { wave: 'sine', from: 140, to: 68, at: 0.32, length: 0.13, gain: 0.5, curve: 2 },
      ...landed(note(0), 0.32, 0.22),
      ...landed(note(3), 0.36, 0.16),
    ],
  },
  wipeOut: {
    label: 'The wipe opens',
    volume: 0.25,
    voices: [
      { wave: 'noise', from: 4200, to: 500, length: 0.45, gain: 0.45, soft: 3000, bits: 3, attack: 0.02, curve: 1.3 },
      { wave: 'sine', from: 115, to: 70, length: 0.45, gain: 0.3, attack: 0.02, curve: 1.3 },
    ],
  },
} satisfies Record<string, RunnerSound>;
