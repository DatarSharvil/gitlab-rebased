import { describe, expect, it } from 'vitest';
import { sameUsername, usernameKey } from './usernames';

const PAIRS = [
  ['the same one', 'alice', 'alice', true],
  ['one spelled in another case', 'Alice', 'alice', true],
  ['one spelled in every case', 'ALICE', 'alice', true],
  ['one that merely starts the same', 'alice2', 'alice', false],
  ['two people', 'alice', 'bob', false],
  // A username is not a path, so nothing here trims or unescapes: what arrives is compared.
  ['one with space around it', ' alice', 'alice', false],
] as const;

describe('two usernames', () => {
  it.each(PAIRS)('read %s as %s', (_case, one, other, same) => {
    expect(sameUsername(one, other)).toBe(same);
  });

  // A store looks a username up rather than comparing it against each one it holds, so the key it
  // indexes by has to agree with the comparison above on every pair, or one of the two decides.
  it.each(PAIRS)('key %s the way they compare', (_case, one, other, same) => {
    expect(usernameKey(one) === usernameKey(other)).toBe(same);
  });
});
