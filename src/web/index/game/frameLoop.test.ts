import { afterEach, describe, expect, it, vi } from 'vitest';
import { frameLoop } from './frameLoop';

const frames = () => {
  const queued = new Map<number, FrameRequestCallback>();
  let next = 0;
  vi.stubGlobal('performance', { now: () => 1000 });
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    queued.set(++next, callback);
    return next;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => queued.delete(id));
  return {
    at: (time: number) => {
      const [first] = [...queued];
      if (!first) return;
      queued.delete(first[0]);
      first[1](time);
    },
    queued: () => queued.size,
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('frameLoop', () => {
  it('steps by the seconds between frames, never more than a twentieth at once', () => {
    const screen = frames();
    const steps: number[] = [];
    const loop = frameLoop((dt) => steps.push(dt));
    loop.start();
    screen.at(1016);
    screen.at(1516);

    expect(steps).toEqual([0.016, 0.05]);
  });

  it('runs once however often it is started, and stops between frames', () => {
    const screen = frames();
    const loop = frameLoop(() => {});
    loop.start();
    loop.start();
    expect({ queued: screen.queued(), running: loop.running }).toEqual({ queued: 1, running: true });

    loop.stop();
    expect({ queued: screen.queued(), running: loop.running }).toEqual({ queued: 0, running: false });
  });

  it('stops for good when a step stops it', () => {
    const screen = frames();
    const loop = frameLoop(() => loop.stop());
    loop.start();
    screen.at(1016);

    expect({ queued: screen.queued(), running: loop.running }).toEqual({ queued: 0, running: false });
  });
});
