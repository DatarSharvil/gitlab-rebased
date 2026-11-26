import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../testing/memoryStorage';
import { kept } from './kept';

describe('a value kept in the browser', () => {
  it('is none until set, then the last one set, then none again once removed', () => {
    const browser = memoryStorage();
    const value = kept('key', () => browser);
    expect(value.get()).toBeUndefined();
    value.set('a');
    value.set('b');
    expect(kept('key', () => browser).get()).toBe('b');
    value.remove();
    expect(value.get()).toBeUndefined();
  });

  it('is none where the browser refuses storage, and setting or removing it throws nothing', () => {
    const value = kept('key', () => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    });
    expect(() => value.set('a')).not.toThrow();
    expect(() => value.remove()).not.toThrow();
    expect(value.get()).toBeUndefined();
  });
});
