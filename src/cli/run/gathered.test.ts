import { describe, expect, it } from 'vitest';
import { Gathered } from './gathered';

describe('what a run has gathered', () => {
  // The failure a reordered run deserves: `undefined` would reach the reader as an empty year.
  it('refuses a name no processor has produced, and says which', () => {
    expect(() => new Gathered().take('network_graph')).toThrow(/network_graph/);
  });
});
