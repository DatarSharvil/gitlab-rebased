import { describe, expect, it } from 'vitest';
import { yourCardStage } from './yourCardStage';

describe('the main road’s stage', () => {
  it('clears the shared stage as the card arrives, so nothing draws over the card', () => {
    const stage = yourCardStage();
    expect(stage.scene).toBe('cleared');
    expect(stage.road).toBeUndefined();
    expect(stage.key).toBeUndefined();
  });

  it('sets the card on the right, with the copy on the left', () => {
    expect(yourCardStage().side).toBe('right');
  });
});
