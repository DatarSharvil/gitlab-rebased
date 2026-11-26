import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../testing/memoryStorage';
import { finishedRun } from './finishedRun';

describe('a finished run', () => {
  it('is not remembered until it is marked, then is', () => {
    const browser = memoryStorage();
    const run = finishedRun('alice', '2026', () => browser);
    expect(run.has()).toBe(false);
    run.mark();
    expect(run.has()).toBe(true);
  });

  it('is remembered per reader and year, however the handle is cased', () => {
    const browser = memoryStorage();
    finishedRun('Alice', '2026', () => browser).mark();
    expect(finishedRun('alice', '2026', () => browser).has()).toBe(true);
    expect(finishedRun('alice', '2025', () => browser).has()).toBe(false);
    expect(finishedRun('bob', '2026', () => browser).has()).toBe(false);
  });
});
