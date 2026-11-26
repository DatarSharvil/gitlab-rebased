import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../testing/memoryStorage';
import { soundSwitch } from './soundSwitch';

describe('whether the reader has sound on', () => {
  it('is on in a browser that kept no choice', () => {
    const sound = soundSwitch(() => memoryStorage());
    sound.sync();
    expect(sound.on.value).toBe(true);
  });

  it('stays off in this browser once turned off, until it is turned back on', () => {
    const held = new Map<string, string>();
    const sound = soundSwitch(() => memoryStorage(held));
    sound.sync();
    sound.toggle();
    expect([sound.on.value, held.get('rebased:sound')]).toEqual([false, 'off']);
    sound.sync();
    expect(sound.on.value).toBe(false);
    sound.toggle();
    expect([sound.on.value, held.has('rebased:sound')]).toEqual([true, false]);
  });
});
