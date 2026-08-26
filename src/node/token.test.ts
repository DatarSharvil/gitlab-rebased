import { describe, expect, it } from 'vitest';
import { assertTokenOwner } from './token';

describe('assertTokenOwner', () => {
  it('accepts a token belonging to the user being reported on', () => {
    expect(() => assertTokenOwner('alice', 'alice')).not.toThrow();
  });

  it('accepts a case difference, because GitLab usernames resolve case-insensitively', () => {
    expect(() => assertTokenOwner('Alice', 'alice')).not.toThrow();
    expect(() => assertTokenOwner('alice', 'ALICE')).not.toThrow();
  });

  it('rejects a token from a different account', () => {
    expect(() => assertTokenOwner('alice-personal', 'alice')).toThrow();
  });

  it('names both accounts, so the user can tell which one is wrong', () => {
    expect(() => assertTokenOwner('alice-personal', 'alice')).toThrow(/alice-personal/);
    expect(() => assertTokenOwner('alice-personal', 'alice')).toThrow(/report is for alice/);
  });

  it('rejects a username that merely contains the target', () => {
    expect(() => assertTokenOwner('alice2', 'alice')).toThrow();
    expect(() => assertTokenOwner('alice', 'alice2')).toThrow();
  });
});
