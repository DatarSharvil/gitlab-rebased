import { describe, expect, it } from 'vitest';
import { sameUsername } from './usernames';

describe('two usernames', () => {
  it.each([
    ['the same one', 'alice', 'alice', true],
    ['one spelled in another case', 'Alice', 'alice', true],
    ['one spelled in every case', 'ALICE', 'alice', true],
    ['one that merely starts the same', 'alice2', 'alice', false],
    ['two people', 'alice', 'bob', false],
    // A username is not a path, so nothing here trims or unescapes: what arrives is compared.
    ['one with space around it', ' alice', 'alice', false],
  ])('read %s as %s', (_case, one, other, same) => {
    expect(sameUsername(one, other)).toBe(same);
  });
});
