import { describe, expect, it } from 'vitest';
import { landsOnCard } from './cardLanding';

describe('a hop that lands on the card', () => {
  it('is one to the card’s deep link', () => {
    expect(landsOnCard(new URL('https://rebased.example/alice/2026#card'))).toBe(true);
  });

  it.each([
    ['the start screen', 'https://rebased.example/alice/2026'],
    ['a level’s deep link', 'https://rebased.example/alice/2026#boot'],
    ['the loader’s hand-off', 'https://rebased.example/alice/2026#from-loader'],
  ])('is not one to %s', (_case, to) => {
    expect(landsOnCard(new URL(to))).toBe(false);
  });
});
