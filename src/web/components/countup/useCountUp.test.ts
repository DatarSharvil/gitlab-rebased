import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import { useCountUp } from './useCountUp';

let now: number;
let frames: Map<number, () => void>;
let nextFrame: number;
let listeners: Set<() => void>;
let query: { matches: boolean };

const timing = { duration: 1000, ease: (t: number) => t };

const scopes: ReturnType<typeof effectScope>[] = [];

function counter(targets: () => readonly number[]) {
  const scope = effectScope();
  scopes.push(scope);
  const counted = scope.run(() => useCountUp(targets, timing));
  if (!counted) throw new Error('the scope refused to run');
  return counted;
}

function frameAt(time: number) {
  now = time;
  const due = [...frames.values()];
  frames.clear();
  for (const frame of due) frame();
}

function reduceMotion(reduced = true) {
  query.matches = reduced;
  for (const handler of [...listeners]) handler();
}

beforeEach(() => {
  now = 0;
  frames = new Map();
  nextFrame = 1;
  listeners = new Set();
  query = { matches: false };
  vi.stubGlobal('document', {});
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('requestAnimationFrame', (frame: () => void) => {
    frames.set(nextFrame, frame);
    return nextFrame++;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.stubGlobal('window', {
    matchMedia: () => ({
      get matches() {
        return query.matches;
      },
      addEventListener: (_: string, handler: () => void) => listeners.add(handler),
      removeEventListener: (_: string, handler: () => void) => listeners.delete(handler),
    }),
  });
});

afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
  vi.unstubAllGlobals();
});

describe('useCountUp', () => {
  it('counts each figure up from zero, a frame at a time, and then stops asking for frames', () => {
    const counted = counter(() => [100, 40]);
    expect(counted.value).toEqual([0, 0]);

    frameAt(500);
    expect(counted.value).toEqual([50, 20]);

    frameAt(1000);
    expect(counted.value).toEqual([100, 40]);
    expect(frames.size).toBe(0);
  });

  it('shows the figures at once when the reader wants reduced motion', () => {
    query.matches = true;

    expect(counter(() => [100]).value).toEqual([100]);
    expect(frames.size).toBe(0);
  });

  it('jumps to the figures when the reader turns on reduced motion mid-count', async () => {
    const counted = counter(() => [100]);
    frameAt(250);

    reduceMotion();
    await nextTick();

    expect(counted.value).toEqual([100]);
    expect(frames.size).toBe(0);
  });

  it('keeps the figures it jumped to when the reader turns reduced motion off again', async () => {
    const counted = counter(() => [100]);
    frameAt(250);

    reduceMotion();
    await nextTick();
    reduceMotion(false);
    await nextTick();

    expect(counted.value).toEqual([100]);
  });

  it('shows figures that changed under reduced motion once motion is back', async () => {
    query.matches = true;
    const figure = ref(100);
    const counted = counter(() => [figure.value]);

    figure.value = 300;
    await nextTick();
    reduceMotion(false);
    await nextTick();

    expect(counted.value).toEqual([300]);
  });

  it('counts again from zero when the figures change', async () => {
    const figure = ref(100);
    const counted = counter(() => [figure.value]);
    frameAt(1000);

    figure.value = 300;
    await nextTick();
    expect(counted.value).toEqual([0]);

    frameAt(1500);
    expect(counted.value).toEqual([150]);
  });

  it('stops counting when its reader goes', () => {
    counter(() => [100]);
    for (const scope of scopes.splice(0)) scope.stop();

    expect(frames.size).toBe(0);
  });
});
