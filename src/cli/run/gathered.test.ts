import { describe, expect, it } from 'vitest';
import { Gathered } from './gathered';

describe('what a run has gathered', () => {
  it('hands a record set back to a later processor', () => {
    const gathered = new Gathered();
    gathered.add('issues', { publicIssues: [{ id: 'gid://gitlab/Issue/1' }], privateIssues: [] });

    expect(gathered.take('issues').publicIssues).toHaveLength(1);
  });

  // The contract `take` states: a reader that changed this would change what a sink already holds.
  it('hands back the value itself rather than a copy of it', () => {
    const gathered = new Gathered();
    const records = { groups: [] };
    gathered.add('groups', records);

    expect(gathered.take('groups')).toBe(records);
  });

  it('answers with the second value when a name is gathered twice', () => {
    const gathered = new Gathered();
    gathered.add('epics', { publicEpics: [], privateEpics: [] });
    gathered.add('epics', { publicEpics: [{ id: 'gid://gitlab/Epic/1' }], privateEpics: [] });

    expect(gathered.take('epics').publicEpics).toHaveLength(1);
  });

  // The failure a reordered run deserves: `undefined` would reach the reader as an empty year.
  it('refuses a name no processor has produced, and says which', () => {
    expect(() => new Gathered().take('network_graph')).toThrow(/network_graph/);
  });
});
