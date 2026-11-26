import { describe, expect, it } from 'vitest';
import { soundSeconds } from './runnerSound';
import { YOUR_CLASS_SOUNDS } from './yourClassSound';

describe('the Your class level sounds', () => {
  it('gives the reveal the longest sound in the level, by seconds', () => {
    const others = (['named', 'gate', 'beam'] as const).map((name) => soundSeconds(YOUR_CLASS_SOUNDS[name]));

    expect(soundSeconds(YOUR_CLASS_SOUNDS.reveal)).toBeGreaterThan(Math.max(...others) + 1);
  });

  it('keeps the printer on the beat of the music: one grid, and three printed layers to a pass of the track', () => {
    const { ambient, assembly } = YOUR_CLASS_SOUNDS;

    expect(assembly.grid).toBe(ambient.grid);
    expect(ambient.seconds / assembly.seconds).toBeCloseTo(3);
  });
});
