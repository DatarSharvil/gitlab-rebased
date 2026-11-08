import { describe, expect, it } from 'vitest';
import { controlOf } from './input';

describe('controlOf', () => {
  it.each([
    ['ArrowLeft', 'left'],
    ['a', 'left'],
    ['A', 'left'],
    ['ArrowRight', 'right'],
    ['d', 'right'],
    ['ArrowUp', 'jump'],
    [' ', 'jump'],
    ['w', 'jump'],
    ['R', 'restart'],
  ])('reads %j as %s', (key, control) => {
    expect(controlOf(key)).toBe(control);
  });

  it('leaves every other key to the page', () => {
    expect([controlOf('Enter'), controlOf('Tab'), controlOf('n')]).toEqual([undefined, undefined, undefined]);
  });
});
