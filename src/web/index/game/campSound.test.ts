import { describe, expect, it } from 'vitest';
import { CAMP_SOUNDS } from './campSound';

describe('the Camp level sounds', () => {
  it('loops its ambient track every thirty-two beats at 130 a minute', () => {
    expect(CAMP_SOUNDS.ambient.seconds).toBeCloseTo((32 * 60) / 130, 3);
  });
});
