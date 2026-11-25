import { describe, expect, it } from 'vitest';
import { soundKept } from './soundKept';

const aBrowser = () => {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
};

describe('whether the reader has sound on', () => {
  it('is on until they turn it off, then off until they turn it back on', () => {
    const browser = aBrowser();
    const sound = soundKept(() => browser);
    expect(sound.on()).toBe(true);
    sound.keep(false);
    expect(soundKept(() => browser).on()).toBe(false);
    sound.keep(true);
    expect(soundKept(() => browser).on()).toBe(true);
  });

  it('is on where the browser refuses storage, and turning it off throws nothing', () => {
    const refusing = () => {
      throw new Error('storage is blocked');
    };
    const sound = soundKept(refusing);

    expect(sound.on()).toBe(true);
    expect(() => sound.keep(false)).not.toThrow();
  });
});
