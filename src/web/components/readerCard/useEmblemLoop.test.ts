import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, shallowRef } from 'vue';
import { CARD_MOTION } from '../../index/game/end/cardMotion';
import { type EmblemLoopOptions, useEmblemLoop } from './useEmblemLoop';

let frames: Map<number, FrameRequestCallback>;
let timers: (() => void)[];
let seen: ((entries: Partial<IntersectionObserverEntry>[]) => void) | undefined;
let observing: number;
let reducedChanged: (() => void) | undefined;
let reduced: boolean;
let clock: number;

const scopes: ReturnType<typeof effectScope>[] = [];

const at = (time: number) => {
  clock = time;
  const [first] = [...frames];
  if (!first) return;
  frames.delete(first[0]);
  first[1](time);
};

const loop = async (options: Partial<EmblemLoopOptions> = {}) => {
  const target = shallowRef<HTMLElement | null>(null);
  const painted: { t: number; build?: number }[] = [];
  const scope = effectScope();
  scopes.push(scope);
  const made = scope.run(() => useEmblemLoop({ target, paint: (t, build) => painted.push({ t, build }), ...options }));
  if (!made) throw new Error('the scope refused to run');
  target.value = {} as HTMLElement;
  await nextTick();
  return { ...made, painted, stop: () => scope.stop() };
};

const show = (ratio: number) => seen?.([{ isIntersecting: ratio > 0, intersectionRatio: ratio }]);

const playFor = (ms: number, every: number) => {
  const until = clock + ms;
  while (frames.size && clock < until) at(clock + every);
};

beforeEach(() => {
  frames = new Map();
  timers = [];
  seen = undefined;
  observing = 0;
  reduced = false;
  clock = 1000;
  let next = 0;
  vi.stubGlobal('document', { hidden: false });
  vi.stubGlobal('performance', { now: () => clock });
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++next, callback);
    return next;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.stubGlobal('window', {
    setTimeout: (run: () => void) => timers.push(run),
    matchMedia: () => ({
      get matches() {
        return reduced;
      },
      addEventListener: (_: string, changed: () => void) => {
        reducedChanged = changed;
      },
      removeEventListener: () => {},
    }),
  });
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: typeof seen) {
        seen = callback;
      }
      observe() {
        observing += 1;
      }
      disconnect() {
        observing -= 1;
      }
    },
  );
});

afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
  vi.unstubAllGlobals();
});

describe('an emblem that moves', () => {
  it('shimmers in once nearly half of it is seen, builds, and holds its built frame within five seconds', async () => {
    const emblem = await loop({ intro: true });
    expect(emblem.stage.value).toBe('pre');

    show(0.2);
    expect(timers).toHaveLength(0);
    show(CARD_MOTION.visible);
    timers.shift()?.();
    at(clock);
    expect(emblem.stage.value).toBe('sweep');

    playFor(CARD_MOTION.moving * 2, CARD_MOTION.frame);

    expect(frames.size).toBe(0);
    expect(emblem.painted.length).toBe(Math.ceil(CARD_MOTION.moving / CARD_MOTION.frame));
    expect(emblem.painted.some(({ build }) => build !== undefined && build < 1)).toBe(true);
    expect(emblem.painted.at(-1)?.build).toBeUndefined();
  });

  it('counts its five seconds only while it is seen', async () => {
    const thumbs = await loop({ every: CARD_MOTION.thumbFrame });
    expect(thumbs.painted).toEqual([{ t: CARD_MOTION.stillAt }]);

    show(0.1);
    show(0);
    playFor(CARD_MOTION.moving * 2, CARD_MOTION.thumbFrame);
    expect(thumbs.painted).toHaveLength(1);

    show(0.1);
    playFor(CARD_MOTION.moving * 2, CARD_MOTION.thumbFrame);
    expect(thumbs.painted).toHaveLength(1 + CARD_MOTION.moving / CARD_MOTION.thumbFrame);
    expect(frames.size).toBe(0);
  });

  it('paints its still and never moves under reduced motion', async () => {
    reduced = true;
    const emblem = await loop({ intro: true });
    show(1);

    expect(emblem.stage.value).toBe('still');
    expect(emblem.painted).toEqual([{ t: CARD_MOTION.stillAt }]);
    expect({ frames: frames.size, timers: timers.length }).toEqual({ frames: 0, timers: 0 });
  });

  it('stops on its still the moment reduced motion is asked for', async () => {
    const thumbs = await loop();
    show(1);
    at(clock + 100);

    reduced = true;
    reducedChanged?.();
    await nextTick();

    expect(thumbs.painted.at(-1)).toEqual({ t: CARD_MOTION.stillAt });
    expect(frames.size).toBe(0);
  });

  it('stops drawing and watching once it is gone', async () => {
    const thumbs = await loop();
    show(1);
    thumbs.stop();

    expect({ frames: frames.size, observing }).toEqual({ frames: 0, observing: 0 });
  });
});
