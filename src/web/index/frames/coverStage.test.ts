import { describe, expect, it } from 'vitest';
import { coverStage } from './coverStage';

describe('the cover’s stage', () => {
  it('is bare: no road, no room and nothing for a screen reader, the title saying it all', () => {
    const stage = coverStage();
    expect(stage.road).toBeUndefined();
    expect(stage.marks).toBeUndefined();
    expect(stage.label).toBe('');
    expect(stage.scene).toBe('cover');
  });
});
