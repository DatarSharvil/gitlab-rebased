import { describe, expect, it } from 'vitest';
import { describeUnreachable, UnreachableTally, unreachableStatus } from './unreachable';

describe('unreachableStatus', () => {
  // The two statuses one disposition arrives with, kept apart because their causes are: a project
  // outside the token's reach against a project that is private to you whatever token you hold.
  it.each([
    [403, 'refused'],
    [404, 'notFound'],
  ])('reads %i as %s', (status, kind) => {
    expect(unreachableStatus(status)).toBe(kind);
  });

  // Every one of these is a failure the run must not read as an empty project: two of them are
  // transient, one is the token being wrong, and the last is no response at all.
  it.each([[500], [503], [401], [429], [undefined]])('leaves %s for the caller to throw', (status) => {
    expect(unreachableStatus(status)).toBeUndefined();
  });
});

describe('UnreachableTally', () => {
  it('counts nothing until something is refused', () => {
    expect(new UnreachableTally().drain()).toEqual({ refused: 0, notFound: 0, absent: 0 });
  });

  it('counts each shape separately', () => {
    const tally = new UnreachableTally();
    tally.record('refused');
    tally.record('refused');
    tally.record('notFound');
    tally.record('absent');

    expect(tally.drain()).toEqual({ refused: 2, notFound: 1, absent: 1 });
  });

  // What makes the report per-processor rather than cumulative: nine processors sharing one client
  // would otherwise each restate every loss the ones before them had.
  it('resets on being read, so a second reader sees only what happened since', () => {
    const tally = new UnreachableTally();
    tally.record('refused');
    tally.drain();

    expect(tally.drain()).toEqual({ refused: 0, notFound: 0, absent: 0 });
  });
});

describe('describeUnreachable', () => {
  it('says nothing when the run reached everything it asked for', () => {
    expect(describeUnreachable({ refused: 0, notFound: 0, absent: 0 })).toBeUndefined();
  });

  it('carries the count, which is the part no other log line has', () => {
    const message = describeUnreachable({ refused: 12, notFound: 3, absent: 4 });

    expect(message).toContain('Could not read 19');
    expect(message).toContain('12 refused');
    expect(message).toContain('3 not found');
    expect(message).toContain('4 answered with no project or group');
  });

  // A mechanism built to make absence visible has published a false statement here before, so
  // each clause is printed only by the count that earned it.
  it('names only the causes that happened', () => {
    const message = describeUnreachable({ refused: 0, notFound: 2, absent: 0 });

    expect(message).toContain('2 not found');
    expect(message).not.toContain('refused');
    expect(message).not.toContain('no project or group');
  });

  // The reader's question is what the report is now missing, not which HTTP status said so.
  it('says what the reader lost', () => {
    expect(describeUnreachable({ refused: 1, notFound: 0, absent: 0 })).toContain('redacted');
  });
});
