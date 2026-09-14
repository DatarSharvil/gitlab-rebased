import { describe, expect, it } from 'vitest';
import { describeTruncated, TruncationTally, truncationsIn } from './truncation';

const walked = (hasNextPage: boolean) => ({ pageInfo: { hasNextPage, endCursor: 'cursor-100' }, nodes: [] });
const bounded = (hasNextPage: boolean) => ({ pageInfo: { hasNextPage }, nodes: [] });

describe('truncationsIn', () => {
  it('finds nothing in an answer that carries no connection at all', () => {
    expect(truncationsIn({ user: { username: 'ada', groupCount: 3 } })).toEqual([]);
  });

  it('finds nothing in a bounded connection that fitted inside its bound', () => {
    expect(truncationsIn({ issue: { labels: bounded(false) } })).toEqual([]);
  });

  it('names the field a bounded connection overflowed', () => {
    expect(truncationsIn({ issue: { labels: bounded(true) } })).toEqual(['labels']);
  });

  /**
   * The distinction the whole file rests on. Both answers say there is another page; only one of
   * them says where it is, and the one that does is a page `walkConnection` is on its way to.
   */
  it('leaves a walked connection alone, cursor and all', () => {
    expect(truncationsIn({ user: { starredProjects: walked(true) } })).toEqual([]);
  });

  it('counts one entry per record, not one per field', () => {
    expect(
      truncationsIn({
        users: { nodes: [{ starredProjects: bounded(true) }, { starredProjects: bounded(false) }, { starredProjects: bounded(true) }] }, // prettier-ignore
      }),
    ).toEqual(['starredProjects', 'starredProjects']);
  });

  // A batch of records is a connection of connections, and the outer one is bounded by the list of
  // ids the run asked for. Both bounds are the run's to be wrong about.
  it('reaches a connection nested inside another one', () => {
    expect(
      truncationsIn({ project: { mergeRequests: { pageInfo: { hasNextPage: true }, nodes: [{ labels: bounded(true) }] } } }), // prettier-ignore
    ).toEqual(['mergeRequests', 'labels']);
  });

  it('reads past a null, which is every root a token may not reach', () => {
    expect(truncationsIn({ group: null, project: { issues: bounded(true) } })).toEqual(['issues']);
  });
});

describe('TruncationTally', () => {
  it('counts nothing until something overflows', () => {
    expect(new TruncationTally().drain()).toEqual(new Map());
  });

  it('counts each field separately', () => {
    const tally = new TruncationTally();
    tally.record('labels');
    tally.record('starredProjects');
    tally.record('labels');

    expect(tally.drain()).toEqual(
      new Map([
        ['labels', 2],
        ['starredProjects', 1],
      ]),
    );
  });

  // The same reason `UnreachableTally` resets: nine processors share one client, and a cumulative
  // tally has every processor restating the losses of the ones before it.
  it('resets on being read, so a second reader sees only what happened since', () => {
    const tally = new TruncationTally();
    tally.record('labels');
    tally.drain();

    expect(tally.drain()).toEqual(new Map());
  });
});

describe('describeTruncated', () => {
  it('says nothing when nothing overflowed', () => {
    expect(describeTruncated(new Map())).toBeUndefined();
  });

  it('names every field and how many records lost part of it, in one sentence', () => {
    const message = describeTruncated(
      new Map([
        ['starredProjects', 2],
        ['labels', 1],
      ]),
    );

    expect(message).toContain('2 starredProjects');
    expect(message).toContain('1 labels');
  });

  // Sorted rather than in the order the tally happened to meet them, so two runs of the same
  // account produce the same line and a reader comparing them is looking at a real difference.
  it('names them in field order, whatever order they overflowed in', () => {
    const message = describeTruncated(
      new Map([
        ['starredProjects', 1],
        ['labels', 1],
      ]),
    );

    expect(message?.indexOf('labels')).toBeLessThan(message?.indexOf('starredProjects') ?? -1);
  });
});
