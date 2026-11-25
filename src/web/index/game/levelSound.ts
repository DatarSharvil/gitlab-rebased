import { note, particles, type RunnerSound, type Voice } from './runnerSound';

/** How long every level's ambient track runs before it loops. */
export const BARS = 16;

/** A voice that sounds at one level for the whole track; its pitch has to fit a whole number of cycles into it. */
export const HELD = { length: BARS, attack: 0, curve: 0 } as const;

interface Track extends RunnerSound {
  seconds: number;
  rate: number;
}

/** A track written at 120 beats a minute, played at another tempo; a held voice still fits whole cycles into it. */
export const paced = <T extends Track>(track: T, bpm: number): T => {
  const quicker = 120 / bpm;
  const seconds = Math.round(track.seconds * quicker * track.rate) / track.rate;
  const whole = (hertz: number) => Math.round(hertz * seconds) / seconds;
  const voices = track.voices.map((voice): Voice => {
    if (voice.length < track.seconds) return { ...voice, at: (voice.at ?? 0) * quicker };
    const flutter = voice.flutter === undefined ? {} : { flutter: whole(voice.flutter) };
    return { ...voice, length: seconds, from: whole(voice.from), ...flutter };
  });
  const echo = track.echo && { echo: { ...track.echo, every: track.echo.every * quicker } };
  return { ...track, seconds, voices, ...echo };
};

export const D = note(0);
export const E = note(1);
export const G = note(2);
export const A = note(3);
export const B = note(4);

/** A chord tone that swells in over two and a half seconds and fades over the next four. */
export const pad = (from: number, at: number, gain: number): Voice[] => [
  { wave: 'sine', from, at, length: 7, gain, attack: 2.5, curve: 1.5 },
  { wave: 'triangle', from: from * 1.004, at, length: 7, gain: gain * 0.3, attack: 2.5, curve: 1.5, soft: 800 },
  { wave: 'sine', from: from * 2, at, length: 6, gain: gain * 0.25, attack: 3, curve: 2 },
];

/** One quiet high note with a soft start, as if from a long way off. */
export const far = (from: number, at: number, gain = 0.025): Voice => ({
  wave: 'sine',
  from,
  at,
  length: 2.5,
  gain,
  attack: 0.08,
  curve: 2.5,
});

/** Soft plucked notes, one every `beat` seconds from `at`, the first of every four a little stronger. */
export const walk = (notes: number[], at: number, beat: number, gain = 0.022): Voice[] =>
  notes.map((from, i) => ({
    wave: 'triangle',
    from,
    at: at + i * beat,
    length: 0.7,
    gain: i % 4 ? gain : gain * 1.35,
    soft: 2500,
    attack: 0.012,
    curve: 2.2,
  }));

/** The runner falling into a level's water. */
export const SPLASH: RunnerSound = {
  label: 'Into the water',
  volume: 0.5,
  echo: { every: 0.09, keep: 0.3 },
  voices: [
    { wave: 'noise', from: 3000, to: 500, length: 0.25, gain: 0.5, soft: 2500, attack: 0.003, curve: 1.5 },
    { wave: 'sine', from: 180, to: 60, length: 0.2, gain: 0.4 },
    ...particles(14, 3000, 1200, 0.35, 1.6, 0.14, 0.03),
  ],
};

export const each = (count: number, voice: (i: number) => Voice): Voice[] =>
  Array.from({ length: count }, (_, i) => voice(i));

/** A soft low thump on every other beat and a very quiet tick halfway through each one, for the whole track. */
export const pulse = (beat: number): Voice[] => [
  ...each(
    BARS / beat / 2,
    (i): Voice => ({ wave: 'sine', from: 110, to: 50, at: i * beat * 2, length: 0.12, gain: 0.1 }),
  ),
  ...each(
    BARS / beat,
    (i): Voice => ({
      wave: 'noise',
      from: 7000,
      at: i * beat + beat / 2,
      length: 0.03,
      gain: 0.012,
      soft: 6000,
      curve: 3,
    }),
  ),
];

/** Three plucked low notes under a chord: on its first and third seconds, and a quieter one leading out of it. */
export const bass = (from: number, at: number): Voice[] =>
  [0, 2, 3.5].map((beat) => ({
    wave: 'triangle',
    from,
    at: at + beat,
    length: 0.9,
    gain: beat === 3.5 ? 0.06 : 0.09,
    soft: 600,
    attack: 0.01,
    curve: 2,
  }));

/** A horn heard across a valley: a round wave with a slow start over the same note an octave down. */
export const horn = (from: number, at: number, length = 0.9, gain = 0.05): Voice[] => [
  { wave: 'pulse', from, at, length, gain, soft: 1300, attack: 0.08, curve: 1.3 },
  { wave: 'sine', from: from / 2, at, length, gain: gain * 0.7, attack: 0.08, curve: 1.3 },
];

/** A big drum: a low note that drops as it rings, with the thud of the skin. */
export const drum = (at: number, gain: number): Voice[] => [
  { wave: 'sine', from: 95, to: 45, at, length: 0.26, gain, curve: 1.8 },
  { wave: 'noise', from: 900, to: 300, at, length: 0.05, gain: gain * 0.5, soft: 400, curve: 2 },
];

/** The buzz of a machine speaking one syllable at a pitch: a rough wave shaken thirty times a second over a hum. */
export const spoken = (from: number, at: number, length: number, gain: number, soft = 1100): Voice[] => [
  { wave: 'pulse', from, at, length, gain, soft, bits: 3, attack: 0.004, curve: 1.5, flutter: 28 },
  { wave: 'square', from: from / 2, at, length, gain: gain * 0.6, soft: soft * 0.36, attack: 0.004, curve: 1.5 },
];

/** One synth note, wide and a little unsteady: a rounded square with a twin tuned just above it and one just below. */
export const synth = (from: number, at: number, length: number, gain: number, soft = 1500, attack = 0.12): Voice[] => [
  { wave: 'square', from, at, length, gain, soft, attack, curve: 1.2 },
  { wave: 'pulse', from: from * 1.007, at, length, gain: gain * 0.7, soft, attack, curve: 1.2 },
  { wave: 'pulse', from: from * 0.993, at, length, gain: gain * 0.7, soft, attack, curve: 1.2 },
];
