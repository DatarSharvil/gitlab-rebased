import { describe, expect, it } from 'vitest';
import { STUDIO_SOUNDS } from './studioSound';

describe('The studio level sounds', () => {
  it('loops its ambient track every sixteen seconds', () => {
    expect(STUDIO_SOUNDS.ambient.seconds).toBe(16);
  });
});
