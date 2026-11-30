import { describe, expect, it, vi } from 'vitest';
import { peakOf } from '../../testing/sounds';
import { STRIDE } from './engine';
import {
  collectedPitch,
  note,
  playThroughSilentSwitch,
  progressPitch,
  RUNNER_SOUNDS,
  renderSound,
  renderSoundSlowly,
  runnerSounds,
  soundSeconds,
  stepPitch,
} from './runnerSound';

const RATE = 44100;

const crossings = (samples: Float32Array, from: number, to: number) => {
  let count = 0;
  for (let i = from + 1; i < to; i++) if ((samples[i - 1] ?? 0) < 0 !== (samples[i] ?? 0) < 0) count++;
  return count;
};

const halves = (samples: Float32Array) => {
  const middle = Math.floor(samples.length / 2);
  return [crossings(samples, 0, middle), crossings(samples, middle, samples.length)] as const;
};

describe('renderSound', () => {
  it('starts a one-off at silence and ends it a sample past its length, and fits a loop to its length exactly', () => {
    const jump = renderSound(RUNNER_SOUNDS.jump, RATE);

    expect(jump.length).toBe(Math.ceil(soundSeconds(RUNNER_SOUNDS.jump) * RATE) + 1);
    expect(jump[0]).toBe(0);
    expect(renderSound(RUNNER_SOUNDS.glide, RATE).length).toBe(Math.ceil(soundSeconds(RUNNER_SOUNDS.glide) * RATE));
  });

  it('holds a glide at one level from its first sample to its last', () => {
    const samples = renderSound(RUNNER_SOUNDS.glide, RATE);
    const quarter = Math.floor(samples.length / 4);

    expect(peakOf(samples.subarray(0, quarter))).toBeGreaterThan(0.15);
    expect(peakOf(samples.subarray(-quarter))).toBeGreaterThan(0.15);
  });

  it('fits a step inside one stride', () => {
    expect(soundSeconds(RUNNER_SOUNDS.step)).toBeLessThan(STRIDE / 2);
  });

  it('renders the same samples every time', () => {
    expect(renderSound(RUNNER_SOUNDS.land, RATE)).toEqual(renderSound(RUNNER_SOUNDS.land, RATE));
  });

  it('rises on a jump and on the way out, and falls on the way in', () => {
    const [jumpStart, jumpEnd] = halves(renderSound(RUNNER_SOUNDS.jump, RATE));
    const [outStart, outEnd] = halves(renderSound(RUNNER_SOUNDS.beamOut, RATE));
    const [inStart, inEnd] = halves(renderSound(RUNNER_SOUNDS.beamIn, RATE));

    expect(jumpEnd).toBeGreaterThan(jumpStart);
    expect(outEnd).toBeGreaterThan(outStart);
    expect(inEnd).toBeLessThan(inStart);
  });

  it('keeps every note on the yo scale of D, an octave every five steps', () => {
    expect(note(0)).toBeCloseTo(293.66);
    expect(note(3) / note(0)).toBeCloseTo(1.5, 2);
    expect(note(5)).toBeCloseTo(note(0) * 2);
  });

  it('steps through the five scale steps from the home note and starts again at the sixth', () => {
    const pitches = [0, 1, 2, 3, 4].map(stepPitch);

    expect(pitches[0]).toBe(1);
    expect(pitches.toSorted((a, b) => a - b)).toEqual(pitches);
    expect(new Set(pitches).size).toBe(5);
    expect(stepPitch(4)).toBeLessThan(2);
    expect(stepPitch(5)).toBe(1);
    expect(stepPitch(-1)).toBe(1);
  });

  it('raises progress through eight scale steps from none done to all, however many there are', () => {
    expect(progressPitch(0, 40)).toBe(1);
    expect(progressPitch(39, 40)).toBe(progressPitch(7, 8));
    expect(progressPitch(40, 40)).toBe(progressPitch(7, 8));
    expect(progressPitch(20, 40)).toBeGreaterThan(progressPitch(10, 40));
    expect(progressPitch(-1, 40)).toBe(1);
    expect(progressPitch(1, 0)).toBe(progressPitch(40, 3));
  });

  it('sounds each collectible a semitone above the last, and never clips on the way', () => {
    const pitches = [1, 2, 3, 4, 5, 6, 7, 8].map(collectedPitch);

    expect(pitches[0]).toBe(1);
    expect(pitches.toSorted((a, b) => a - b)).toEqual(pitches);
    expect(new Set(pitches).size).toBe(8);
    for (const pitch of pitches) expect(peakOf(renderSound(RUNNER_SOUNDS.collect, RATE, pitch))).toBeLessThanOrEqual(1);
  });

  it('keeps every sound shorter than the motion it plays over', () => {
    expect(soundSeconds(RUNNER_SOUNDS.jump)).toBeLessThan(0.2);
    expect(soundSeconds(RUNNER_SOUNDS.land)).toBeLessThan(0.12);
    expect(soundSeconds(RUNNER_SOUNDS.beamIn)).toBeLessThan(1.3);
    expect(soundSeconds(RUNNER_SOUNDS.beamOut)).toBeLessThan(1);
    expect(soundSeconds(RUNNER_SOUNDS.finalBeamOut)).toBeLessThan(1.8);
  });
});

describe('playThroughSilentSwitch', () => {
  it('asks an iPhone to play through its silent switch', () => {
    const audioSession = { type: 'auto' };
    playThroughSilentSwitch({ audioSession });

    expect(audioSession.type).toBe('playback');
  });

  it('leaves a browser without an audio session alone', () => {
    expect(() => playThroughSilentSwitch({})).not.toThrow();
    expect(() => playThroughSilentSwitch(undefined)).not.toThrow();
  });
});

describe('runnerSounds', () => {
  const speaker = (state: AudioContextState) => {
    const started: number[] = [];
    const starts: number[] = [];
    const stopped: number[] = [];
    const ramps: number[] = [];
    const param = () => ({
      value: 0,
      setValueAtTime: () => {},
      linearRampToValueAtTime: (value: number) => ramps.push(value),
    });
    const node = { connect: (to: unknown) => to };
    let wake = () => {};
    const context = {
      sampleRate: RATE,
      currentTime: 0,
      state,
      destination: node,
      resume: () =>
        new Promise<void>((resolve) => {
          wake = () => {
            context.state = 'running';
            resolve();
          };
        }),
      createBuffer: (_channels: number, length: number) => ({ length, copyToChannel: () => {} }),
      createBufferSource: () => ({
        ...node,
        buffer: null as { length: number } | null,
        loop: false,
        start(when = 0) {
          started.push(this.buffer?.length ?? 0);
          starts.push(when);
        },
        stop: () => stopped.push(1),
      }),
      createGain: () => ({ ...node, gain: param() }),
      close: () => Promise.resolve(),
    };
    return { context: context as unknown as AudioContext, started, starts, stopped, ramps, wake: () => wake() };
  };

  it('plays a sound at once when the browser lets it', () => {
    const { context, started } = speaker('running');
    runnerSounds(() => context).play(RUNNER_SOUNDS.jump);

    expect(started).toEqual([renderSound(RUNNER_SOUNDS.jump, RATE).length]);
  });

  it('plays a held sound once the reader presses soon after, and drops it when they press late', async () => {
    let now = 0;
    const soon = speaker('suspended');
    runnerSounds(
      () => soon.context,
      () => now,
    ).play(RUNNER_SOUNDS.jump);
    now = 100;
    soon.wake();
    await Promise.resolve();
    expect(soon.started).toHaveLength(1);

    const late = speaker('suspended');
    runnerSounds(
      () => late.context,
      () => now,
    ).play(RUNNER_SOUNDS.jump);
    now = 1000;
    late.wake();
    await Promise.resolve();
    expect(late.started).toEqual([]);
  });

  it('holds one glide however often it is asked for, and lets it go when stopped', () => {
    const { context, started, stopped } = speaker('running');
    const sounds = runnerSounds(() => context);
    sounds.play(RUNNER_SOUNDS.glide);
    sounds.play(RUNNER_SOUNDS.glide);
    expect(started).toHaveLength(1);

    sounds.stop(RUNNER_SOUNDS.glide);
    sounds.stop(RUNNER_SOUNDS.glide);
    expect(stopped).toHaveLength(1);
  });

  it('never starts a glide that was stopped while the browser still held it', async () => {
    const { context, started, wake } = speaker('suspended');
    const sounds = runnerSounds(() => context);
    sounds.play(RUNNER_SOUNDS.glide);
    sounds.stop(RUNNER_SOUNDS.glide);
    wake();
    await Promise.resolve();

    expect(started).toEqual([]);
  });

  it('starts the loops still wanted when a key or a touch wakes the browser, however long it took', async () => {
    let now = 0;
    const { context, started, wake } = speaker('suspended');
    const sounds = runnerSounds(
      () => context,
      () => now,
    );
    sounds.play(RUNNER_SOUNDS.glide);
    sounds.play(RUNNER_SOUNDS.glide);
    now = 60_000;
    sounds.wake();
    wake();
    await Promise.resolve();

    expect(started).toHaveLength(1);
  });

  it('renders a long loop between frames, then starts it if it is still wanted', async () => {
    const long = { ...RUNNER_SOUNDS.glide, rate: 8000 };
    const wanted = speaker('running');
    const sounds = runnerSounds(() => wanted.context);
    sounds.play(long);
    expect(wanted.started).toEqual([]);
    await vi.waitFor(() => expect(wanted.started).toEqual([renderSound(long, 8000).length]));

    const dropped = speaker('running');
    const others = runnerSounds(() => dropped.context);
    others.play(long);
    others.stop(long);
    await renderSoundSlowly(long, 8000);
    expect(dropped.started).toEqual([]);
  });

  it('renders the same samples slowly as at once', async () => {
    expect(await renderSoundSlowly(RUNNER_SOUNDS.land, RATE)).toEqual(renderSound(RUNNER_SOUNDS.land, RATE));
  });

  it('starts a loop at its share of its volume and eases to a new share while it plays', () => {
    const { context, ramps } = speaker('running');
    const sounds = runnerSounds(() => context);
    const { glide } = RUNNER_SOUNDS;
    sounds.share(glide, 0.25);
    sounds.play(glide);
    sounds.share(glide, 0.25);
    sounds.share(glide, 1);

    expect(ramps).toEqual([glide.volume * 0.25, glide.volume]);
  });

  it('starts a loop with a grid on the next whole count of it, and any other sound at once', () => {
    const { context, starts } = speaker('running');
    Object.assign(context, { currentTime: 1.01 });
    const sounds = runnerSounds(() => context);
    sounds.play({ ...RUNNER_SOUNDS.glide, grid: 0.3 });
    sounds.play(RUNNER_SOUNDS.jump);

    expect(starts[0]).toBeCloseTo(1.2);
    expect(starts[1]).toBe(0);
  });

  it('plays no one-off while muted, keeps a loop running under the mute, and fades back in when unmuted', () => {
    const { context, started, ramps } = speaker('running');
    const sounds = runnerSounds(() => context);
    sounds.mute(true);
    sounds.play(RUNNER_SOUNDS.jump);
    sounds.play(RUNNER_SOUNDS.glide);
    expect(started).toHaveLength(1);

    sounds.mute(false);
    sounds.play(RUNNER_SOUNDS.jump);
    expect(started).toHaveLength(2);
    expect(ramps.at(-1)).toBe(1);

    sounds.mute(true);
    expect(ramps.at(-1)).toBe(0);
  });

  it('plays nothing, and throws nothing, where the browser will give it no audio system', () => {
    const sounds = runnerSounds(() => undefined);

    expect(() => {
      sounds.play(RUNNER_SOUNDS.jump);
      sounds.play(RUNNER_SOUNDS.glide);
      sounds.stop(RUNNER_SOUNDS.glide);
      sounds.share(RUNNER_SOUNDS.glide, 0.5);
      sounds.mute(true);
      sounds.wake();
      sounds.retire();
      sounds.close();
    }).not.toThrow();
  });

  it('asks for an audio system again on the next sound, after one was refused', () => {
    const { context, started } = speaker('running');
    let refused = true;
    const sounds = runnerSounds(() => (refused ? undefined : context));
    sounds.play(RUNNER_SOUNDS.glide);
    refused = false;
    sounds.play(RUNNER_SOUNDS.glide);

    expect(started).toHaveLength(1);
  });
});
