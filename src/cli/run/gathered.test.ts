import { describe, expect, it } from 'vitest';
import { Gathered } from './gathered';

describe('what a run has gathered', () => {
  it('refuses a name no processor has produced, and says which', () => {
    expect(() => new Gathered().take('contributions')).toThrow(/contributions/);
  });
});
