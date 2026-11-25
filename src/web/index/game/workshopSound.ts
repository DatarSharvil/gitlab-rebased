import { A, B, BARS, D, drum, E, each, G, HELD, horn, pad, spoken } from './levelSound';
import { note, particles, type RunnerSound, scatter, type Voice } from './runnerSound';

const BEAT = 1 / 3;
const CHORD = BEAT * 8;
const BEATS = BARS / BEAT;
const LOW = note(0) / 2;
const ROOM = { every: 0.045, keep: 0.6, times: 8 } as const;
const HALL = { every: 0.06, keep: 0.62, times: 9 } as const;
const MID = [A, B, D * 2, E * 2];

const count = (length: number) => Array.from({ length }, (_, i) => i);

/** A hammer on the bench: a dull mid knock with the ring taken off it. */
const hammer = (at: number, gain: number): Voice[] => [
  { wave: 'triangle', from: 330, to: 250, at, length: 0.06, gain, soft: 1400, attack: 0.002, curve: 2.6 },
  { wave: 'noise', from: 2600, to: 1100, at, length: 0.03, gain: gain * 0.7, soft: 2400, curve: 2.6 },
];

/** A chord rolled sixteen notes to the bar, with a rough edge under the smooth one: made by hand, powered. */
const worked = (notes: number[], at: number): Voice[] =>
  count(32).flatMap((i): Voice[] => {
    const from = notes[[0, 1, 2, 3, 2, 1][i % 6] ?? 0] ?? D;
    const when = at + i * (BEAT / 4);
    return [
      { wave: 'triangle', from, at: when, length: 0.18, gain: i % 4 ? 0.02 : 0.03, soft: 1500, attack: 0.006 },
      { wave: 'square', from: from / 2, at: when, length: 0.08, gain: 0.02, soft: 1500, bits: 2, curve: 1.8 },
    ];
  });

/** A rough low note on every beat, the first and fifth leaned on. */
const drive = (from: number, at: number): Voice[] =>
  each(8, (i) => ({
    wave: 'square',
    from,
    at: at + i * BEAT,
    length: 0.26,
    gain: i % 4 ? 0.07 : 0.1,
    soft: 600,
    bits: 4,
    attack: 0.005,
    curve: 1.6,
  }));

/** A burst of six fast notes, like a tape reader catching up. */
const chatter = (burst: number): Voice[] =>
  each(6, (i) => ({
    wave: 'pulse',
    from: MID[Math.floor(scatter(burst * 6 + i) * MID.length)] ?? A,
    at: burst * CHORD + CHORD * 0.6 + i * 0.045,
    length: 0.04,
    gain: 0.016,
    soft: 2400,
    bits: 3,
    curve: 2,
  }));

const TAPS = [
  { later: 0, share: 1 },
  { later: 0.085, share: 0.5 },
  { later: 0.17, share: 0.3 },
  { later: 0.255, share: 0.17 },
];

/** A horn through a machine in a hard room: a round note, a coarse edge, a detuned twin and a buzz, four times. */
const signalHorn = (from: number, at: number, length: number, gain: number): Voice[] =>
  TAPS.flatMap(({ later, share }): Voice[] => {
    const when = at + later;
    const level = gain * share;
    return [
      ...horn(from, when, length, level),
      { wave: 'square', from, at: when, length: length * 0.8, gain: level * 0.6, soft: 1900, bits: 2, attack: 0.02 },
      { wave: 'pulse', from: from * 1.006, at: when, length: length * 0.8, gain: level * 0.35, soft: 2200, bits: 3 },
      { wave: 'pulse', from: from / 2, at: when, length: length * 0.8, gain: level * 0.4, soft: 900, flutter: 28 },
    ];
  });

/** Three notes stepping up into a held one: something earned. */
const earned = (steps: [number, number, number], at: number): Voice[] => [
  ...signalHorn(steps[0], at + BEAT * 0.5, 0.3, 0.04),
  ...signalHorn(steps[1], at + BEAT * 1.5, 0.3, 0.04),
  ...signalHorn(steps[2], at + BEAT * 2.5, 1.5, 0.048),
];

/** The machine answering: one low syllable on each of the beats given. */
const said = (from: number, beats: number[], at: number): Voice[] =>
  beats.flatMap((beat, i) => spoken(i === beats.length - 1 ? from * 1.5 : from, at + beat * BEAT, 0.15, 0.085, 1800));

/** A rough run of notes falling down the scale, one every half beat. */
const tumble = (notes: number[], at: number): Voice[] =>
  notes.map((from, i) => ({
    wave: 'square',
    from,
    at: at + i * (BEAT / 2),
    length: 0.2,
    gain: 0.042,
    soft: 1700,
    bits: 2,
    attack: 0.004,
    curve: 1.6,
  }));

const drums: Voice[] = [
  ...count(BEATS).flatMap((i) => drum(i * BEAT, 0.18)),
  ...count(BEATS / 2).flatMap((i) => hammer(i * BEAT * 2 + BEAT, 0.09)),
  ...count(BEATS / 4).flatMap((i) => hammer(i * BEAT * 4 + BEAT * 3.5, 0.05)),
  ...each(
    BEATS * 2,
    (i): Voice => ({
      wave: 'noise',
      from: 6000,
      at: i * (BEAT / 2),
      length: 0.02,
      gain: i % 2 ? 0.014 : 0.007,
      soft: 5000,
      curve: 3,
    }),
  ),
];

/** A reactor igniting: a stepped rise, a whir, a spark, a word from the machine, then it hums for `hold` seconds. */
const powered = (hold: number, gain: number): Voice[] => [
  { wave: 'square', from: LOW / 2, to: LOW, steps: 4, length: 0.26, gain, soft: 2200, bits: 3, curve: 1 },
  { wave: 'noise', from: 400, to: 3600, length: 0.3, gain: gain * 0.8, soft: 2600, attack: 0.18, curve: 1 },
  { wave: 'noise', from: 5000, to: 1500, at: 0.24, length: 0.05, gain: gain * 0.7, bits: 3, curve: 2.4 },
  { wave: 'sine', from: 130, to: 70, at: 0.26, length: 0.1, gain: gain * 1.1, curve: 2.2 },
  ...spoken(LOW * 1.5, 0.26, 0.14, gain * 0.9, 2000),
  {
    wave: 'pulse',
    from: LOW,
    at: 0.3,
    length: hold,
    gain: gain * 0.4,
    soft: 900,
    bits: 3,
    flutter: 28,
    attack: 0.05,
    curve: 1.3,
  },
  { wave: 'square', from: LOW / 2, at: 0.3, length: hold, gain: gain * 0.3, soft: 420, attack: 0.05, curve: 1.3 },
  {
    wave: 'triangle',
    from: LOW * 2,
    at: 0.3,
    length: hold * 0.7,
    gain: gain * 0.22,
    soft: 1200,
    attack: 0.05,
    curve: 1.6,
  },
];

/** A reactor sounds a scale step higher for each rung of rarity; one with no rarity sounds the lowest. */
export const rarityPitch = (rarity: number | null) => note(Math.max(0, rarity ?? 0)) / note(0);

/** Which of the three reactor sounds a rarity earns: the top rung its own, the two under it the middle one. */
export const reactorOf = (rarity: number | null, rungs: number) => {
  if (rarity !== null && rarity >= rungs - 1) return WORKSHOP_SOUNDS.legendary;
  if (rarity !== null && rarity >= rungs - 3) return WORKSHOP_SOUNDS.rare;
  return WORKSHOP_SOUNDS.reactor;
};

export const WORKSHOP_SOUNDS = {
  ambient: {
    label: 'The workshop ambient',
    volume: 0.75,
    loop: true,
    seconds: BARS,
    rate: 16000,
    fade: 1.5,
    echo: { every: BEAT * 0.75, keep: 0.36 },
    voices: [
      { wave: 'sine', from: 146.875, gain: 0.05, flutter: 0.125, ...HELD },
      { wave: 'square', from: 73.4375, gain: 0.04, soft: 350, bits: 2, flutter: 3, ...HELD },
      { wave: 'square', from: 110, gain: 0.022, soft: 600, bits: 3, flutter: 3, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.03, soft: 300, ...HELD },
      ...count(6).flatMap(chatter),
      ...drums,
      ...[D / 2, E / 2, G / 4, A / 4, B / 4, A / 4].flatMap((root, i) => drive(root, i * CHORD)),
      ...worked([D / 2, A / 2, D, E], 0),
      ...worked([E / 2, B / 2, E, G], CHORD),
      ...worked([G / 2, D, G, B], CHORD * 2),
      ...worked([A / 2, E, A, B], CHORD * 3),
      ...worked([B / 2, D, A, B], CHORD * 4),
      ...worked([A / 2, E, A, B], CHORD * 5),
      ...pad(D / 2, 0, 0.045),
      ...pad(A / 2, 0, 0.04),
      ...pad(E / 2, CHORD, 0.045),
      ...pad(B / 2, CHORD, 0.04),
      ...pad(G / 2, CHORD * 2, 0.045),
      ...pad(D, CHORD * 2, 0.04),
      ...pad(A / 2, CHORD * 3, 0.045),
      ...pad(E, CHORD * 3, 0.04),
      ...pad(B / 2, CHORD * 4, 0.045),
      ...pad(D, CHORD * 4, 0.04),
      ...pad(A / 2, CHORD * 5, 0.045),
      ...pad(E, CHORD * 5, 0.04),
      ...earned([D, E, A], 0),
      ...said(E / 2, [4.5, 5, 5.75, 6.5], CHORD),
      ...signalHorn(G, CHORD * 2 + BEAT * 0.5, 0.9, 0.045),
      ...signalHorn(B, CHORD * 2 + BEAT * 3.5, 1.3, 0.045),
      ...tumble([B, A, G, E, D, B / 2], CHORD * 3 + BEAT * 4),
      ...signalHorn(B, CHORD * 4 + BEAT * 0.5, 0.3, 0.04),
      ...signalHorn(G, CHORD * 4 + BEAT * 1.25, 0.3, 0.04),
      ...signalHorn(A, CHORD * 4 + BEAT * 2, 1.7, 0.048),
      ...said(A / 2, [0.5, 1.25, 2, 2.75], CHORD * 5),
      ...spoken(A / 2, CHORD * 5 + BEAT * 4, 1.1, 0.07, 1800),
    ],
  },
  hum: {
    label: 'Reactors running',
    volume: 0.35,
    loop: true,
    seconds: 4,
    rate: 16000,
    fade: 1,
    voices: [
      { wave: 'triangle', from: 110, length: 4, gain: 0.12, soft: 500, attack: 0, curve: 0, flutter: 0.5 },
      { wave: 'sine', from: 146.75, length: 4, gain: 0.06, attack: 0, curve: 0, flutter: 0.75 },
      { wave: 'pulse', from: 220, length: 4, gain: 0.02, soft: 700, attack: 0, curve: 0, flutter: 9 },
      { wave: 'noise', from: 7000, length: 4, gain: 0.04, soft: 600, attack: 0, curve: 0 },
    ],
  },
  reactor: {
    label: 'A reactor lights',
    volume: 0.5,
    echo: ROOM,
    voices: powered(1.6, 0.36),
  },
  rare: {
    label: 'A rare reactor lights',
    volume: 0.55,
    echo: { every: 0.14, keep: 0.35, times: 4 },
    voices: [...powered(2, 0.36), ...signalHorn(LOW * 2, 0.28, 0.25, 0.1), ...signalHorn(LOW * 3, 0.5, 0.8, 0.11)],
  },
  legendary: {
    label: 'A legendary reactor lights',
    volume: 0.62,
    echo: { every: 0.16, keep: 0.4, times: 5 },
    voices: [
      ...powered(2.6, 0.36),
      ...drum(0.26, 0.4),
      ...signalHorn(LOW * 2, 0.28, 0.25, 0.1),
      ...signalHorn(LOW * 3, 0.5, 0.25, 0.1),
      ...signalHorn(LOW * 4, 0.72, 1.6, 0.12),
      ...signalHorn(LOW * 3, 0.72, 1.6, 0.07),
      ...particles(10, 1800, 4200, 0.6, 1.3, 0.05, 0.72),
    ],
  },
  charging: {
    label: 'The core charges',
    volume: 0.6,
    echo: HALL,
    voices: [
      {
        wave: 'square',
        from: LOW / 2,
        to: LOW * 4,
        steps: 18,
        length: 2.3,
        gain: 0.3,
        soft: 2000,
        bits: 3,
        attack: 1.6,
      },
      {
        wave: 'pulse',
        from: LOW / 2,
        to: LOW * 2,
        length: 2.3,
        gain: 0.26,
        soft: 1100,
        flutter: 14,
        attack: 1.4,
        curve: 1,
      },
      { wave: 'noise', from: 200, to: 5200, length: 2.3, gain: 0.3, soft: 3000, attack: 1.9, curve: 0.8 },
      { wave: 'triangle', from: 55, to: 110, length: 2.3, gain: 0.3, soft: 400, attack: 1, curve: 1 },
      ...count(9).map(
        (i): Voice => ({
          wave: 'noise',
          from: 5000,
          to: 1500,
          at: 0.3 + 2 * (i / 9) ** 0.6,
          length: 0.04,
          gain: 0.1 + i * 0.02,
          bits: 3,
          curve: 2.4,
        }),
      ),
    ],
  },
  charge: {
    label: 'The core takes a level',
    volume: 0.45,
    echo: ROOM,
    voices: [
      ...drum(0, 0.45),
      ...spoken(LOW, 0, 0.3, 0.45, 2000),
      { wave: 'noise', from: 5000, to: 1500, length: 0.05, gain: 0.25, bits: 3, curve: 2.4 },
    ],
  },
  named: {
    label: 'Contributor level reached',
    volume: 0.8,
    echo: { every: 0.11, keep: 0.5, times: 9 },
    trim: 0.5,
    voices: [
      { wave: 'noise', from: 6000, to: 300, length: 0.5, gain: 0.5, soft: 4000, attack: 0.004, curve: 1.6 },
      { wave: 'sine', from: 160, to: 38, length: 0.9, gain: 0.6, curve: 1.4 },
      {
        wave: 'square',
        from: LOW * 2,
        to: LOW / 4,
        steps: 10,
        length: 0.5,
        gain: 0.26,
        soft: 1800,
        bits: 3,
        curve: 1.2,
      },
      ...drum(0, 0.55),
      ...drum(BEAT, 0.36),
      ...drum(BEAT * 2, 0.46),
      ...signalHorn(D, 0.02, 0.3, 0.11),
      ...signalHorn(A, BEAT, 0.3, 0.11),
      ...signalHorn(D * 2, BEAT * 2, 2.6, 0.12),
      ...signalHorn(A, BEAT * 2, 2.6, 0.08),
      ...signalHorn(D / 2, BEAT * 2, 2.6, 0.1),
      ...[D / 4, D / 2, A / 2, D].flatMap((from, i) => spoken(from, BEAT * 2 + i * 0.04, 2.6, 0.11, 1600)),
      { wave: 'noise', from: 7000, at: BEAT * 2, length: 2.4, gain: 0.18, soft: 500, attack: 0.1, curve: 1.4 },
      ...count(4).flatMap((i) =>
        each(
          5,
          (k): Voice => ({
            wave: 'pulse',
            from: [D, E, G, A, B][(i + k) % 5] ?? D,
            at: BEAT * 2 + 0.3 + i * 0.35 + k * 0.04,
            length: 0.035,
            gain: 0.06,
            soft: 2200,
            bits: 3,
            curve: 2,
          }),
        ),
      ),
    ],
  },
} satisfies Record<string, RunnerSound>;
