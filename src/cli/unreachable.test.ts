import { describe, expect, it } from 'vitest';
import { describeUnreachable, unreachableStatus } from './unreachable';

describe('unreachableStatus', () => {
  it.each([[429]])('leaves %s for the caller to throw', (status) => {
    expect(unreachableStatus(status)).toBeUndefined();
  });
});

describe('describeUnreachable', () => {
  it('carries the count, which is the part no other log line has', () => {
    const message = describeUnreachable({ refused: 12, notFound: 3, absent: 4 });

    expect(message).toContain('Could not read 19');
    expect(message).toContain('12 refused');
    expect(message).toContain('3 not found');
    expect(message).toContain('4 answered with no project or group');
  });

  it('names only the causes that happened', () => {
    const message = describeUnreachable({ refused: 0, notFound: 2, absent: 0 });

    expect(message).toContain('2 not found');
    expect(message).not.toContain('refused');
    expect(message).not.toContain('no project or group');
  });
});
