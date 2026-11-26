import { describe, expect, it } from 'vitest';
import { DUO_BAY_SOUNDS } from './duoBaySound';
import { soundSeconds } from './runnerSound';

describe('the Duo bay level sounds', () => {
  it('rings a letter on in the hall for half a second after its note', () => {
    expect(soundSeconds(DUO_BAY_SOUNDS.letter)).toBeCloseTo(0.12 + 9 * 0.06);
  });
});
