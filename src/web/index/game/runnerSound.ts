export type Wave = 'pulse' | 'square' | 'triangle' | 'sine' | 'noise';

export interface Voice {
  wave: Wave;
  from: number;
  to?: number;
  at?: number;
  length: number;
  gain: number;
  attack?: number;
  curve?: number;
  flutter?: number;
  /** Moves the pitch in this many held steps, not a slide. */
  steps?: number;
  /** Rounds off everything above this many hertz. */
  soft?: number;
  /** Holds the wave to this many bits of level. */
  bits?: number;
}

export interface RunnerSound {
  label: string;
  volume: number;
  voices: Voice[];
  loop?: boolean;
  /** Starts a loop on the next whole count of this many seconds, so two loops with one grid keep time together. */
  grid?: number;
  /** Scales every voice at once, for a sound whose echoes pile up past what its voices add to. */
  trim?: number;
  /** A loop's length, where its voices ring past its end and wrap round to its start. */
  seconds?: number;
  /** How long a loop takes to fade in and out. */
  fade?: number;
  /** Samples a second for a long sound with nothing high in it, which is then rendered between frames. */
  rate?: number;
  /** Repeats the sound quieter each time, three times unless told; in a loop the repeats carry on round the seam. */
  echo?: { every: number; keep: number; times?: number };
}

const ATTACK = 0.004;
const CURVE = 2;
const FADE = 0.09;
const ECHOES = 3;
const TAIL = 0.01;

const YO = [0, 2, 5, 7, 9];
const D4 = 293.66;

/** The runner's scale: the yo pentatonic on D, counted in scale steps up from D4. */
export const note = (step: number) => D4 * 2 ** (Math.floor(step / YO.length) + (YO[step % YO.length] ?? 0) / 12);

export const stepPitch = (step: number) => note(Math.max(0, step) % YO.length) / note(0);

export const progressPitch = (done: number, of: number) =>
  note(Math.min(7, Math.floor((8 * Math.max(0, done)) / Math.max(1, of)))) / note(0);

/** How far up a collect sounds: a semitone for each collectible held, as the scarf lights. */
export const collectedPitch = (got: number) => 2 ** ((Math.max(1, got) - 1) / 12);

export const pon = (from: number, at: number, length: number, gain: number): Voice => ({
  wave: 'sine',
  from: from * 1.6,
  to: from * 0.9,
  at,
  length,
  gain,
  curve: 2.5,
});

/** A fixed number from 0 to 1 for each whole number, so what is scattered is scattered the same every time. */
export const scatter = (i: number) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;

/** Short high grains whose pitch drifts from one end to the other; `bunch` above 1 crowds them toward the start. */
export const particles = (
  count: number,
  from: number,
  to: number,
  span: number,
  bunch: number,
  gain: number,
  at = 0,
): Voice[] =>
  Array.from({ length: count }, (_, i) => {
    const along = i / (count - 1);
    return {
      wave: 'sine' as const,
      from: from * (to / from) ** along * (0.75 + scatter(i) * 0.5),
      at: at + span * along ** (1 / bunch),
      length: 0.012 + scatter(i + 40) * 0.02,
      gain: gain * (0.5 + scatter(i + 80) * 0.5),
      attack: 0.001,
      curve: 3,
    };
  });

export const RUNNER_SOUNDS = {
  step: {
    label: 'Run',
    volume: 0.285,
    voices: [
      { wave: 'noise', from: 1000, to: 350, length: 0.035, gain: 0.6, soft: 450, attack: 0.002, curve: 2 },
      { wave: 'sine', from: 130, to: 70, length: 0.025, gain: 0.18, curve: 2.5 },
      { wave: 'noise', from: 3000, to: 1500, length: 0.03, gain: 0.14, soft: 3000, bits: 3, curve: 2.5 },
      { wave: 'noise', from: 5000, at: 0.008, length: 0.04, gain: 0.04, soft: 4000, attack: 0.008, curve: 2 },
    ],
  },
  jump: {
    label: 'Jump',
    volume: 0.427,
    voices: [
      { wave: 'noise', from: 700, to: 2600, length: 0.12, gain: 0.4, soft: 2500, attack: 0.01, curve: 1.5 },
      { wave: 'sine', from: note(0), to: note(3), steps: 3, length: 0.1, gain: 0.4 },
    ],
  },
  doubleJump: {
    label: 'Double jump',
    volume: 0.361,
    voices: [
      pon(note(3) / 2, 0, 0.08, 0.55),
      { wave: 'noise', from: 1400, to: 5200, length: 0.13, gain: 0.5, soft: 4000, attack: 0.003, curve: 1.6 },
      { wave: 'noise', from: 300, to: 900, length: 0.09, gain: 0.3, soft: 700, curve: 2 },
    ],
  },
  glide: {
    label: 'Glide',
    volume: 0.285,
    loop: true,
    seconds: 2.4,
    voices: [
      { wave: 'noise', from: 9000, length: 2.4, gain: 0.7, soft: 280, attack: 0, curve: 0, flutter: 0.8333 },
      { wave: 'noise', from: 9000, length: 2.4, gain: 0.15, soft: 900, attack: 0, curve: 0, flutter: 1.25 },
      ...[0.3, 1.15, 1.9].flatMap((at): Voice[] => [
        { wave: 'noise', from: 7000, at, length: 0.38, gain: 0.8, soft: 200, attack: 0.09, curve: 2 },
        { wave: 'noise', from: 9000, at: at + 0.03, length: 0.2, gain: 0.03, soft: 2500, attack: 0.05, curve: 2 },
      ]),
    ],
  },
  land: {
    label: 'Land',
    volume: 0.427,
    voices: [
      { wave: 'noise', from: 900, to: 250, length: 0.06, gain: 0.7, soft: 350, attack: 0.002, curve: 2 },
      { wave: 'sine', from: 120, to: 55, length: 0.04, gain: 0.3, curve: 2.5 },
      { wave: 'noise', from: 3200, to: 1400, length: 0.045, gain: 0.16, soft: 3000, bits: 3, curve: 2.5 },
      { wave: 'noise', from: 5000, at: 0.015, length: 0.08, gain: 0.06, soft: 4000, attack: 0.01, curve: 2 },
    ],
  },
  collect: {
    label: 'Collect',
    volume: 0.522,
    echo: { every: 0.07, keep: 0.25 },
    voices: [
      { wave: 'noise', from: 900, to: 6000, length: 0.22, gain: 0.3, soft: 4000, attack: 0.06, curve: 1.2 },
      { wave: 'sine', from: note(0), to: note(5), steps: 4, length: 0.18, gain: 0.3, attack: 0.008 },
      { wave: 'sine', from: note(0) / 2, length: 0.2, gain: 0.25, attack: 0.05 },
      ...particles(20, 2000, 7000, 0.3, 1.2, 0.16, 0.04),
    ],
  },
  beamIn: {
    label: 'Beam in',
    volume: 0.522,
    echo: { every: 0.07, keep: 0.25 },
    voices: [
      { wave: 'noise', from: 7000, to: 400, length: 0.5, gain: 0.55, soft: 3500, attack: 0.12, curve: 0.7 },
      ...particles(26, 6200, 1100, 0.44, 0.6, 0.2),
      pon(note(0) / 2, 0.46, 0.12, 0.6),
    ],
  },
  beamOut: {
    label: 'Beam out',
    volume: 0.522,
    echo: { every: 0.07, keep: 0.25 },
    voices: [
      { wave: 'noise', from: 400, to: 8000, length: 0.55, gain: 0.55, soft: 4500, attack: 0.25, curve: 0.8 },
      ...particles(26, 1100, 6800, 0.6, 1.7, 0.2),
    ],
  },
  finalBeamOut: {
    label: 'Final beam out',
    volume: 0.57,
    echo: { every: 0.12, keep: 0.35 },
    voices: [
      pon(note(0) / 2, 0, 0.14, 0.6),
      { wave: 'noise', from: 250, to: 9000, length: 1.15, gain: 0.55, soft: 5000, attack: 0.6, curve: 0.8 },
      { wave: 'noise', from: 120, to: 700, length: 0.9, gain: 0.3, soft: 600, attack: 0.3, curve: 1 },
      ...particles(60, 900, 7500, 1.2, 2.2, 0.2),
    ],
  },
} satisfies Record<string, RunnerSound>;

export type RunnerSoundName = keyof typeof RUNNER_SOUNDS;

export const RUNNER_SOUND_NAMES = Object.keys(RUNNER_SOUNDS) as RunnerSoundName[];

export const soundSeconds = (sound: RunnerSound) =>
  sound.seconds ??
  Math.max(...sound.voices.map((v) => (v.at ?? 0) + v.length)) +
    (sound.echo ? sound.echo.every * (sound.echo.times ?? ECHOES) : 0);

const hiss = () => {
  let state = 0x2f6e2b1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x80000000 - 1;
  };
};

const level = (wave: Wave, phase: number, held: number) => {
  if (wave === 'pulse') return phase < 0.25 ? 0.75 : -0.25;
  if (wave === 'square') return phase < 0.5 ? 0.5 : -0.5;
  if (wave === 'triangle') return 1 - 4 * Math.abs(phase - 0.5);
  if (wave === 'sine') return Math.sin(phase * Math.PI * 2);
  return held;
};

const blank = (sound: RunnerSound, sampleRate: number): Float32Array<ArrayBuffer> =>
  new Float32Array(Math.ceil(soundSeconds(sound) * sampleRate) + (sound.loop ? 0 : 1));

const addVoice = (samples: Float32Array, sound: RunnerSound, voice: Voice, sampleRate: number, pitch: number) => {
  const random = hiss();
  const start = Math.round((voice.at ?? 0) * sampleRate);
  const count = Math.floor(voice.length * sampleRate);
  const glide = (voice.to ?? voice.from) / voice.from;
  const attack = voice.attack ?? ATTACK;
  const curve = voice.curve ?? CURVE;
  const pass = voice.soft ? 1 - Math.exp((-2 * Math.PI * voice.soft) / sampleRate) : 1;
  const levels = voice.bits ? 2 ** (voice.bits - 1) : 0;
  const steady = (voice.from * pitch) / sampleRate;
  let phase = 0;
  let held = random();
  let smooth = 0;
  for (let i = 0; i < count; i++) {
    const t = i / sampleRate;
    const part = t / voice.length;
    const along = voice.steps ? Math.min(1, Math.floor(part * voice.steps) / (voice.steps - 1 || 1)) : part;
    const flutter = voice.flutter ? 0.65 + 0.35 * Math.cos(Math.PI * 2 * voice.flutter * t) : 1;
    const swell = attack && t < attack ? t / attack : 1;
    const envelope = swell * (curve ? (1 - part) ** curve : 1) * flutter;
    smooth += (level(voice.wave, phase, held) - smooth) * pass;
    const stepped = levels ? Math.round(smooth * levels) / levels : smooth;
    const at = sound.loop ? (start + i) % samples.length : start + i;
    samples[at] = (samples[at] ?? 0) + stepped * envelope * voice.gain;
    phase += glide === 1 ? steady : steady * glide ** along;
    if (phase >= 1) {
      phase -= Math.floor(phase);
      held = random();
    }
  }
};

const finish = (samples: Float32Array, sound: RunnerSound, sampleRate: number) => {
  if (sound.trim) for (let i = 0; i < samples.length; i++) samples[i] = (samples[i] ?? 0) * sound.trim;
  if (sound.echo) {
    const delay = Math.round(sound.echo.every * sampleRate);
    const dry = sound.loop ? samples.slice() : samples;
    const length = samples.length;
    for (let i = sound.loop ? 0 : delay; i < (sound.loop ? length * 2 : length); i++) {
      const at = i % length;
      samples[at] = (dry[at] ?? 0) + (samples[(at - delay + length) % length] ?? 0) * sound.echo.keep;
    }
  }
  const tail = Math.floor(TAIL * sampleRate);
  if (sound.loop) {
    const step = (samples[0] ?? 0) - (samples.at(-1) ?? 0);
    const meet = Math.min(samples.length, tail * 3);
    for (let i = 1; i <= meet; i++) {
      const at = samples.length - 1 - meet + i;
      samples[at] = (samples[at] ?? 0) + (step * i) / meet;
    }
    return;
  }
  for (let i = 0; i <= tail; i++) {
    const at = samples.length - 1 - i;
    samples[at] = ((samples[at] ?? 0) * i) / tail;
  }
};

/** One channel of samples between -1 and 1. Noise holds each random level for one cycle of the voice's pitch. */
export const renderSound = (sound: RunnerSound, sampleRate: number, pitch = 1): Float32Array<ArrayBuffer> => {
  const samples = blank(sound, sampleRate);
  for (const voice of sound.voices) addVoice(samples, sound, voice, sampleRate, pitch);
  finish(samples, sound, sampleRate);
  return samples;
};

const SLICE = 5;

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** The same samples as renderSound, a few milliseconds of voices at a time with the frame let through between. */
export const renderSoundSlowly = async (sound: RunnerSound, sampleRate: number): Promise<Float32Array<ArrayBuffer>> => {
  const samples = blank(sound, sampleRate);
  let since = Date.now();
  for (const voice of sound.voices) {
    addVoice(samples, sound, voice, sampleRate, 1);
    if (Date.now() - since < SLICE) continue;
    await nextTask();
    since = Date.now();
  }
  await nextTask();
  finish(samples, sound, sampleRate);
  return samples;
};

type Speaker = Pick<
  AudioContext,
  | 'sampleRate'
  | 'currentTime'
  | 'state'
  | 'resume'
  | 'createBuffer'
  | 'createBufferSource'
  | 'createGain'
  | 'destination'
  | 'close'
>;

interface Held {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/** A browser warns when sound is set up before the reader has pressed anything, so nothing is until they have. */
const unpressed = () => typeof navigator !== 'undefined' && navigator.userActivation?.hasBeenActive === false;

const STALE = 200;
const EASE = 0.5;
const HUSH = 0.25;
const RETIRE = 3000;

let shared: AudioContext | undefined;

/** Safari on iOS 16.4 and later, and every other iOS browser since they all run on it. */
interface SessionNavigator {
  audioSession?: { type: string };
}

/** iPhone mutes web audio on its silent switch; asking for playback, as a video does, plays through it. */
export const playThroughSilentSwitch = (
  on: SessionNavigator | undefined = globalThis.navigator as SessionNavigator,
) => {
  if (on?.audioSession) on.audioSession.type = 'playback';
};

/** The page's one audio system. A browser allows only a few and refuses the next: then no sound, and no error. */
const pageSpeaker = (): Speaker | undefined => {
  try {
    if (!shared) playThroughSilentSwitch();
    shared ??= new AudioContext();
    return shared;
  } catch {
    return undefined;
  }
};

/** Lets go of a player's place in the audio system. The page's own is left running for whoever plays next. */
const released = (speaker: Speaker | undefined, master: GainNode | undefined) => {
  if (speaker && speaker !== shared) void speaker.close();
  else (master as { disconnect?: () => void } | undefined)?.disconnect?.();
};

export const runnerSounds = (open: () => Speaker | undefined = pageSpeaker, clock: () => number = Date.now) => {
  let speaker: Speaker | undefined;
  const buffers = new Map<RunnerSound, Map<number, AudioBuffer>>();
  const bufferOf = (to: Speaker, sound: RunnerSound, pitch: number) => {
    const pitched = buffers.get(sound) ?? new Map<number, AudioBuffer>();
    buffers.set(sound, pitched);
    const known = pitched.get(pitch);
    if (known) return known;
    const samples = renderSound(sound, to.sampleRate, pitch);
    const buffer = to.createBuffer(1, samples.length, to.sampleRate);
    buffer.copyToChannel(samples, 0);
    pitched.set(pitch, buffer);
    return buffer;
  };
  const long = new Map<RunnerSound, AudioBuffer | null>();
  let master: GainNode | undefined;
  let muted = false;
  const out = (to: Speaker) => {
    if (master) return master;
    master = to.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(to.destination);
    return master;
  };
  const shares = new Map<RunnerSound, number>();
  const wanted = new Set<RunnerSound>();
  const held = new Map<RunnerSound, Held>();
  const sounded = (to: Speaker, sound: RunnerSound, pitch: number) => {
    if (sound.loop && (!wanted.has(sound) || held.has(sound))) return;
    if (muted && !sound.loop) return;
    if (sound.rate && !long.get(sound)) {
      if (long.has(sound)) return;
      const rate = sound.rate;
      long.set(sound, null);
      void renderSoundSlowly(sound, rate).then((samples) => {
        if (to !== speaker) return;
        const buffer = to.createBuffer(1, samples.length, rate);
        buffer.copyToChannel(samples, 0);
        long.set(sound, buffer);
        sounded(to, sound, pitch);
      });
      return;
    }
    const source = to.createBufferSource();
    const gain = to.createGain();
    source.buffer = long.get(sound) ?? bufferOf(to, sound, pitch);
    source.loop = !!sound.loop;
    if (sound.loop) {
      gain.gain.setValueAtTime(0, to.currentTime);
      gain.gain.linearRampToValueAtTime(sound.volume * (shares.get(sound) ?? 1), to.currentTime + (sound.fade ?? FADE));
      held.set(sound, { source, gain });
    } else gain.gain.value = sound.volume;
    source.connect(gain).connect(out(to));
    const grid = sound.loop ? sound.grid : undefined;
    source.start(grid ? Math.ceil(to.currentTime / grid) * grid : 0);
  };
  return {
    /** A browser holds sound until the reader has pressed something; a one-off asked for before then is dropped. */
    play: (sound: RunnerSound, pitch = 1) => {
      if (!speaker && unpressed()) return;
      if (sound.loop && wanted.has(sound)) return;
      const to = speaker ?? open();
      if (!to) return;
      speaker = to;
      if (sound.loop) wanted.add(sound);
      if (to.state === 'running') return sounded(to, sound, pitch);
      const asked = clock();
      void to.resume().then(() => {
        if (to === speaker && (sound.loop || clock() - asked < STALE)) sounded(to, sound, pitch);
      });
    },
    stop: (sound: RunnerSound) => {
      wanted.delete(sound);
      const playing = held.get(sound);
      if (!playing || !speaker) return;
      held.delete(sound);
      const until = speaker.currentTime + (sound.fade ?? FADE);
      playing.gain.gain.setValueAtTime(playing.gain.gain.value, speaker.currentTime);
      playing.gain.gain.linearRampToValueAtTime(0, until);
      playing.source.stop(until);
    },
    /** Fades everything out, or back in. Loops keep running under a mute, so the music has not lost its place. */
    mute: (on: boolean) => {
      muted = on;
      if (!master || !speaker) return;
      master.gain.setValueAtTime(master.gain.value, speaker.currentTime);
      master.gain.linearRampToValueAtTime(on ? 0 : 1, speaker.currentTime + HUSH);
    },
    /** Sets how much of its volume a loop plays at, from 0 to 1, easing to it if the loop is already sounding. */
    share: (sound: RunnerSound, share: number) => {
      if ((shares.get(sound) ?? 1) === share) return;
      shares.set(sound, share);
      const playing = held.get(sound);
      if (!playing || !speaker) return;
      playing.gain.gain.setValueAtTime(playing.gain.gain.value, speaker.currentTime);
      playing.gain.gain.linearRampToValueAtTime(sound.volume * share, speaker.currentTime + EASE);
    },
    /** Called from a key or a touch, which is when a browser lets held sound through: the loops wanted start. */
    wake: () => {
      const to = speaker;
      if (!to || to.state === 'running') return;
      void to.resume().then(() => {
        if (to === speaker) for (const sound of wanted) sounded(to, sound, 1);
      });
    },
    /** Fades every loop out and lets what is still sounding finish, then lets the audio go. For a view going away. */
    retire: () => {
      const leaving = speaker;
      if (!leaving) return;
      for (const [sound, playing] of held) {
        const until = leaving.currentTime + (sound.fade ?? FADE);
        playing.gain.gain.setValueAtTime(playing.gain.gain.value, leaving.currentTime);
        playing.gain.gain.linearRampToValueAtTime(0, until);
        playing.source.stop(until);
      }
      const output = master;
      wanted.clear();
      held.clear();
      shares.clear();
      speaker = undefined;
      master = undefined;
      buffers.clear();
      long.clear();
      setTimeout(() => released(leaving, output), RETIRE);
    },
    close: () => {
      wanted.clear();
      for (const playing of held.values()) playing.source.stop();
      held.clear();
      shares.clear();
      released(speaker, master);
      speaker = undefined;
      master = undefined;
      buffers.clear();
      long.clear();
    },
  };
};
