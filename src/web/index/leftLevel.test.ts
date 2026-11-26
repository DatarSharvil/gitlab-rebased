import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../testing/memoryStorage';
import { leftLevel, levelKept } from './leftLevel';

describe('the level left', () => {
  it('is kept per reader and year, however the handle is cased', () => {
    const tab = memoryStorage();
    leftLevel('Alice', '2026', () => tab).set('big-climb');
    expect(leftLevel('alice', '2026', () => tab).get()).toBe('big-climb');
    expect(leftLevel('alice', '2025', () => tab).get()).toBeUndefined();
    expect(leftLevel('bob', '2026', () => tab).get()).toBeUndefined();
  });
});

describe('the level kept on entering one', () => {
  it('is the level an owner enters past Boot', () => {
    expect(levelKept('big-climb', 2, false)).toBe('big-climb');
  });

  it('is none on Boot, Continue there being Restart', () => {
    expect(levelKept('boot', 0, false)).toBeUndefined();
  });

  it('is none for a visitor, whose start screen never offers Continue', () => {
    expect(levelKept('big-climb', 2, true)).toBeUndefined();
  });
});
