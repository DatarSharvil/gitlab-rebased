import { describe, expect, it } from 'vitest';
import { deepLinkOf, FROM_LOADER, fromLoader } from './deepLink';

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

describe('an arrival from the loader', () => {
  const at = (hash: string) => ({ pathname: '/rebased/2026', search: '?v=3', hash });

  it('leaves the address its path and query without the flag, so Back and a reload open the start screen', () => {
    expect(fromLoader(at(FROM_LOADER))).toBe('/rebased/2026?v=3');
  });

  it.each([
    ['no hash', ''],
    ['the card', '#card'],
    ['a level', '#big-climb'],
    ['the flag as part of another hash', '#from-loader-2'],
  ])('is not one from %s, which stays in the address', (_case, hash) => {
    expect(fromLoader(at(hash))).toBeUndefined();
  });
});
