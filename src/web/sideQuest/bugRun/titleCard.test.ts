import { describe, expect, it } from 'vitest';
import type { Remembering } from '../../index/kept';
import { memoryStorage } from '../../testing/memoryStorage';
import { markSeen, opensOn, wayOut } from './titleCard';

describe('the phase a round of Bug run opens on', () => {
  it('is the title card every time on the start screen', () => {
    const storage = memoryStorage();

    opensOn('play', () => storage);
    markSeen('play', () => storage);

    expect(opensOn('play', () => storage)).toBe('title');
  });

  it('is the title card on the loader until it is marked seen there, and play after', () => {
    const storage = memoryStorage();
    const first = opensOn('gather', () => storage);

    markSeen('gather', () => storage);

    expect([first, opensOn('gather', () => storage), opensOn('gather', () => storage)]).toEqual([
      'title',
      'playing',
      'playing',
    ]);
  });

  it('is the title card on the loader of a browser that saw it only on the start screen', () => {
    const storage = memoryStorage();

    markSeen('play', () => storage);

    expect(opensOn('gather', () => storage)).toBe('title');
  });

  it.each([
    ['that throws on reaching it', () => thrown()],
    ['that throws on reading it', () => ({ getItem: thrown, setItem: thrown, removeItem: thrown })],
    ['that reads but throws on writing', () => ({ getItem: () => null, setItem: thrown, removeItem: thrown })],
  ])('is the title card on the loader of a browser whose storage is one %s', (_, storage: () => Remembering) => {
    markSeen('gather', storage);

    expect(opensOn('gather', storage)).toBe('title');
  });
});

describe('the title card', () => {
  it('opening a round begins it over the runner, and Esc leaves Bug run', () => {
    expect(wayOut('opening')).toEqual({ label: 'Play', action: 'begin', escape: 'leave', runner: true });
  });

  it('opened from the paused card resumes the round over the runner, and Esc goes back to the paused card', () => {
    expect(wayOut('paused')).toEqual({ label: 'Resume', action: 'resume', escape: 'paused', runner: true });
  });

  it('opened from round over begins a new round with no runner drawn, and Esc goes back to round over', () => {
    expect(wayOut('over')).toEqual({ label: 'Play', action: 'begin', escape: 'over', runner: false });
  });
});

const thrown = (): never => {
  throw new DOMException('The operation is insecure.', 'SecurityError');
};
