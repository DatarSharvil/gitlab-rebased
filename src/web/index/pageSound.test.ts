import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RunnerSound } from './game/runnerSound';

const player = vi.hoisted(() => ({
  play: vi.fn(),
  stop: vi.fn(),
  share: vi.fn(),
  mute: vi.fn(),
  wake: vi.fn(),
  retire: vi.fn(),
}));

vi.mock('./game/runnerSound', () => ({ runnerSounds: () => player }));

const { pageSound } = await import('./pageSound');

const loop = (label: string): RunnerSound => ({ label, volume: 1, voices: [], loop: true });
const TRACK = loop('track');
const LAYER = loop('layer');

const handlers = new Map<string, (event: Event) => void>();
class Pressed {
  readonly isTrusted = true;
  readonly repeat = false;
  readonly target = null;
  constructor(readonly key: string) {}
}
const key = (name: string) => new Pressed(name) as unknown as Event;

describe('the sound of a page that is not a level', () => {
  beforeEach(() => {
    vi.stubGlobal('navigator', { userActivation: { hasBeenActive: true, isActive: true } });
    vi.stubGlobal('KeyboardEvent', Pressed);
    vi.stubGlobal('addEventListener', (type: string, handler: (event: Event) => void) => handlers.set(type, handler));
    vi.stubGlobal('removeEventListener', (type: string) => handlers.delete(type));
    for (const spy of Object.values(player)) spy.mockClear();
  });

  it('takes a layer it asked for with it, so the next page starts on its own track alone', () => {
    const loading = pageSound();
    loading.stand(TRACK);
    loading.over(LAYER, 0.5);
    loading.listen();
    loading.leave();

    const menu = pageSound();
    menu.stand(TRACK);
    menu.listen();

    expect(player.play).toHaveBeenLastCalledWith(TRACK);
    expect(player.play.mock.calls.filter(([sound]) => sound === LAYER)).toHaveLength(1);
    menu.leave();
  });

  it('keeps the track the next page asked for before the last one had left', () => {
    const loading = pageSound();
    loading.stand(TRACK);
    loading.over(LAYER);
    loading.listen();

    const menu = pageSound();
    menu.stand(TRACK);
    loading.leave();
    player.play.mockClear();
    menu.listen();

    expect(player.play.mock.calls).toEqual([[TRACK]]);
    menu.leave();
  });

  it('gives M back when the page that yielded it to a game leaves', () => {
    const loading = pageSound();
    loading.yield(true);
    loading.listen();
    loading.leave();

    const menu = pageSound();
    menu.listen();
    const was = menu.on.value;
    handlers.get('keydown')?.(key('m'));

    expect(menu.on.value).toBe(!was);
    menu.toggle();
    menu.leave();
  });
});
