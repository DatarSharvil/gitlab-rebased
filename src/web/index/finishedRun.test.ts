import { describe, expect, it } from 'vitest';
import { finishedRun } from './finishedRun';

const aBrowser = () => {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  };
};

describe('a finished run', () => {
  it('is not remembered until it is marked, then is', () => {
    const browser = aBrowser();
    const run = finishedRun('alice', '2026', () => browser);
    expect(run.has()).toBe(false);
    run.mark();
    expect(run.has()).toBe(true);
  });

  it('is remembered per reader and year, however the handle is cased', () => {
    const browser = aBrowser();
    finishedRun('Alice', '2026', () => browser).mark();
    expect(finishedRun('alice', '2026', () => browser).has()).toBe(true);
    expect(finishedRun('alice', '2025', () => browser).has()).toBe(false);
    expect(finishedRun('bob', '2026', () => browser).has()).toBe(false);
  });

  it('is not remembered where the browser refuses storage, and marking it throws nothing', () => {
    const refusing = () => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    };
    const run = finishedRun('alice', '2026', refusing);
    expect(() => run.mark()).not.toThrow();
    expect(run.has()).toBe(false);
  });
});
