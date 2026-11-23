import { describe, expect, it } from 'vitest';
import { leftLevel, levelKept } from './leftLevel';

const aTab = () => {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
};

describe('the level left', () => {
  it('is none until a level is kept, then is the last one kept', () => {
    const tab = aTab();
    const left = leftLevel('alice', '2026', () => tab);
    expect(left.at()).toBeUndefined();
    left.keep('boot');
    left.keep('big-climb');
    expect(left.at()).toBe('big-climb');
  });

  it('is none again once forgotten', () => {
    const tab = aTab();
    const left = leftLevel('alice', '2026', () => tab);
    left.keep('big-climb');
    left.forget();
    expect(left.at()).toBeUndefined();
  });

  it('is kept per reader and year, however the handle is cased', () => {
    const tab = aTab();
    leftLevel('Alice', '2026', () => tab).keep('big-climb');
    expect(leftLevel('alice', '2026', () => tab).at()).toBe('big-climb');
    expect(leftLevel('alice', '2025', () => tab).at()).toBeUndefined();
    expect(leftLevel('bob', '2026', () => tab).at()).toBeUndefined();
  });

  it('is none where the browser refuses storage, and keeping or forgetting it throws nothing', () => {
    const refusing = () => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    };
    const left = leftLevel('alice', '2026', refusing);
    expect(() => left.keep('big-climb')).not.toThrow();
    expect(() => left.forget()).not.toThrow();
    expect(left.at()).toBeUndefined();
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
