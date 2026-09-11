import { afterEach, describe, expect, it } from 'vitest';
import { errorChain, loggableRef, MAX_CAUSE_DEPTH } from './logger';

const originalCI = process.env.CI;

afterEach(() => {
  if (originalCI === undefined) {
    delete process.env.CI;
  } else {
    process.env.CI = originalCI;
  }
});

describe('loggableRef', () => {
  it('withholds a project path under CI', () => {
    process.env.CI = 'true';

    expect(loggableRef('closed-group/closed-project')).toBe('<withheld>');
  });

  it("keeps the path outside CI, where the log is the developer's own", () => {
    delete process.env.CI;

    expect(loggableRef('closed-group/closed-project')).toBe('closed-group/closed-project');
  });

  it('withholds numeric and gid references too', () => {
    process.env.CI = 'true';

    expect(loggableRef(42)).toBe('<withheld>');
    expect(loggableRef('gid://gitlab/Group/7')).toBe('<withheld>');
  });

  it('names the absence rather than printing undefined', () => {
    delete process.env.CI;

    expect(loggableRef(undefined)).toBe('unknown');
    expect(loggableRef(null)).toBe('unknown');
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

  it('terminates on a chain that links back to itself', () => {
    const first = new Error('first');
    const second = new Error('second', { cause: first });
    (first as { cause?: unknown }).cause = second;

    expect(errorChain(first).at(-1)).toMatch(/chain continues past/);
  });
});
