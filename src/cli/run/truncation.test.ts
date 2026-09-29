import { describe, expect, it } from 'vitest';
import { describeTruncated, TruncationTally, truncationsIn } from './truncation';

const walked = (hasNextPage: boolean) => ({ pageInfo: { hasNextPage, endCursor: 'cursor-100' }, nodes: [] });
const bounded = (hasNextPage: boolean) => ({ pageInfo: { hasNextPage }, nodes: [] });

describe('truncationsIn', () => {
  it('leaves a walked connection alone, cursor and all', () => {
    expect(truncationsIn({ user: { starredProjects: walked(true) } })).toEqual([]);
  });

  it('counts one entry per record, not one per field', () => {
    expect(
      truncationsIn({
        users: { nodes: [{ starredProjects: bounded(true) }, { starredProjects: bounded(false) }, { starredProjects: bounded(true) }] }, // biome-ignore format: the records read a row at a time
      }),
    ).toEqual(['starredProjects', 'starredProjects']);
  });

  it('reaches a connection nested inside another one', () => {
    expect(
      truncationsIn({ project: { mergeRequests: { pageInfo: { hasNextPage: true }, nodes: [{ labels: bounded(true) }] } } }), // biome-ignore format: one response a line
    ).toEqual(['mergeRequests', 'labels']);
  });

  it('reads past a null, which is every root a token may not reach', () => {
    expect(truncationsIn({ group: null, project: { issues: bounded(true) } })).toEqual(['issues']);
  });
});

describe('TruncationTally', () => {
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

  it('resets on being read, so a second reader sees only what happened since', () => {
    const tally = new TruncationTally();
    tally.record('labels');
    tally.drain();

    expect(tally.drain()).toEqual(new Map());
  });
});

describe('describeTruncated', () => {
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
