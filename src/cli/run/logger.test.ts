import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsoleLogger, commandLineReader, errorChain, MAX_CAUSE_DEPTH } from './logger';

describe('a console logger', () => {
  afterEach(() => vi.restoreAllMocks());

  const printed = (): string[] => {
    const lines: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => void lines.push(line));

    return lines;
  };

  it("says a subject's path and its chatter where the run's owner reads it", () => {
    const lines = printed();
    const owners = new ConsoleLogger('owner');

    owners.safe('Fetching project info for closed-group/closed-project');

    expect(owners.ref('closed-group/closed-project')).toBe('closed-group/closed-project');
    expect(lines.join('\n')).toContain('closed-group/closed-project');
  });

  it('withholds both where the reader is not said, a prefixed step included', () => {
    const lines = printed();
    const unsaid = new ConsoleLogger().prefixed('[Issues]');

    unsaid.safe('Fetching project info for closed-group/closed-project');

    expect(unsaid.ref('closed-group/closed-project')).toBe('<withheld>');
    expect(lines).toEqual([]);
  });

  it("reads a job log as anybody's, it being published, and a terminal as its owner's", () => {
    expect(commandLineReader({ CI: 'true' })).toBe('other');
    expect(commandLineReader({})).toBe('owner');
  });
});

const nested = (depth: number): Error => {
  let error = new Error('the deepest cause');
  for (let i = depth - 1; i > 0; i--) {
    error = new Error(`level ${i}`, { cause: error });
  }
  return error;
};

describe('errorChain', () => {
  // `pg` reports a host that answered nothing as an AggregateError with no message of its own.
  it('leaves out a cause that says nothing, a blank line naming no reason being no reason', () => {
    const silent = new Error('No store at localhost:5432', { cause: new AggregateError([], '') });

    expect(errorChain(silent)).toEqual(['No store at localhost:5432']);
  });

  it('reads top down, so the processor comes before what the server said', () => {
    const error = new Error('Failed to process issues', {
      cause: new Error('Failed to fetch GQL after 5 attempts', { cause: new Error('503 Request timed out') }),
    });

    expect(errorChain(error)).toEqual([
      'Failed to process issues',
      '  caused by: Failed to fetch GQL after 5 attempts',
      '    caused by: 503 Request timed out',
    ]);
  });

  it('handles an error with no cause, and a thrown non-error', () => {
    expect(errorChain(new Error('alone'))).toEqual(['alone']);
    expect(errorChain('a bare string')).toEqual(['a bare string']);
  });

  it('says so when it stops early, rather than shortening the chain silently', () => {
    const chain = errorChain(nested(MAX_CAUSE_DEPTH + 3));

    expect(chain).toHaveLength(MAX_CAUSE_DEPTH + 1);
    expect(chain.at(-1)).toMatch(/chain continues past 10 causes/);
  });

  it('does not claim truncation when the chain ends on its own', () => {
    const chain = errorChain(nested(MAX_CAUSE_DEPTH));

    expect(chain).toHaveLength(MAX_CAUSE_DEPTH);
    expect(chain.join('\n')).not.toMatch(/continues past/);
  });

  it('terminates on a chain of causes that all say nothing, and links back to itself', () => {
    const first = new AggregateError([], '');
    const second = new AggregateError([], '', { cause: first });
    (first as { cause?: unknown }).cause = second;

    expect(errorChain(new Error('No store at localhost:5432', { cause: first })).at(-1)).toMatch(/continues past/);
  });

  it('terminates on a chain that links back to itself', () => {
    const first = new Error('first');
    const second = new Error('second', { cause: first });
    (first as { cause?: unknown }).cause = second;

    expect(errorChain(first).at(-1)).toMatch(/chain continues past/);
  });
});
