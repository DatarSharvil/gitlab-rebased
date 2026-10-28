import { describe, expect, it } from 'vitest';
import { campfireAlpha, campfirePixels } from './campfire';
import { blankPageStage } from './frames/blankPageStage';
import { coverStage } from './frames/coverStage';
import { finaleStage } from './frames/finaleStage';
import { yourCardStage } from './frames/yourCardStage';
import { stageCells } from './stage';
import { SETTLED, stagePhases } from './timeline';

const CELLS = stageCells(3);
const BLANK_PAGE = blankPageStage(CELLS);
const FINALE = finaleStage(BLANK_PAGE);
const STAGES = [coverStage(CELLS), BLANK_PAGE, BLANK_PAGE, FINALE, yourCardStage(FINALE)];

describe('campfireAlpha', () => {
  it('burns on the cover, dies down as the lead block leaves it, and is out through the content frames', () => {
    expect(campfireAlpha(STAGES, 0, SETTLED)).toBe(1);
    expect(campfireAlpha(STAGES, 1, stagePhases(0))).toBe(1);
    expect(campfireAlpha(STAGES, 1, stagePhases(0.2))).toBeGreaterThan(0);
    expect(campfireAlpha(STAGES, 1, stagePhases(0.4))).toBe(0);
    expect(campfireAlpha(STAGES, 2, SETTLED)).toBe(0);
  });

  it('lights again as the finale brings the lead block home', () => {
    expect(campfireAlpha(STAGES, 3, stagePhases(0.3))).toBe(0);
    expect(campfireAlpha(STAGES, 3, SETTLED)).toBe(1);
    expect(campfireAlpha(STAGES, 4, stagePhases(0.5))).toBe(1);
  });
});

describe('campfirePixels', () => {
  it('flickers with time, and holds one flame with no embers under reduced motion', () => {
    expect(campfirePixels(1, true)).toEqual(campfirePixels(9, true));
    expect(campfirePixels(1, false)).not.toEqual(campfirePixels(1.5, false));
    expect(campfirePixels(1, false).length).toBeGreaterThan(campfirePixels(1, true).length);
  });

  it('keeps the fire on whole pixels inside its own square', () => {
    for (const time of [0, 0.4, 1.7, 3.3]) {
      for (const { x, y } of campfirePixels(time, false)) {
        expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
        expect(Math.abs(x)).toBeLessThanOrEqual(6);
        expect(y).toBeLessThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(-16);
      }
    }
  });
});
