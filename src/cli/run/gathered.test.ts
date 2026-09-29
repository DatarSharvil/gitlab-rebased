import { describe, expect, it } from 'vitest';
import { Gathered } from './gathered';

describe('what a run has gathered', () => {
  it('hands a record set back to a later processor', () => {
    const gathered = new Gathered();
    gathered.add('issues', { publicIssues: [{ id: 'gid://gitlab/Issue/1' }], privateIssues: [] });

    expect(gathered.take('issues').publicIssues).toHaveLength(1);
  });

  // The failure a reordered run deserves: `undefined` would reach the reader as an empty year.
  it('refuses a name no processor has produced, and says which', () => {
    expect(() => new Gathered().take('network_graph')).toThrow(/network_graph/);
  });
});
