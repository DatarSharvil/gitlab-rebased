import { describe, expect, it } from 'vitest';
import { deepLinkOf } from './deepLink';

const SHOWN = ['boot', 'glow-water', 'big-climb', 'your-class'] as const;

describe('where a link into the run leads', () => {
  it('leads to the card', () => {
    expect(deepLinkOf('#card', SHOWN)).toBe('card');
  });

  it('leads to a level by its place in this run', () => {
    expect(deepLinkOf('#big-climb', SHOWN)).toBe(2);
    expect(deepLinkOf('#boot', SHOWN)).toBe(0);
  });

  it.each([
    ['no hash', ''],
    ['an unknown id', '#nowhere'],
    ['a level this year does not show', '#canal'],
    ['an id without its hash', 'card'],
  ])('leads nowhere from %s, so the start screen opens', (_case, hash) => {
    expect(deepLinkOf(hash, SHOWN)).toBeUndefined();
  });
});
