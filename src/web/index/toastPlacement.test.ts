import { describe, expect, it } from 'vitest';
import { CLEARANCE, nearRunner } from './toastPlacement';

const desktop = { left: 18, right: 1262, top: 64, bottom: 656 };
const toast = { width: 200, height: 22 };
const runner = (x: number, feet: number) => ({ left: x - 10, right: x + 10, top: feet - 30, bottom: feet });

const headline = [
  { left: 64, right: 530, top: 135, bottom: 195 },
  { left: 64, right: 404, top: 195, bottom: 245 },
];
const counter = { left: 64, right: 252, top: 325, bottom: 345 };

describe('a toast near the runner', () => {
  it('sits centred above the runner’s head when that clears the caption', () => {
    expect(nearRunner(toast, runner(710, 440), [...headline, counter], desktop, false)).toEqual({
      left: 610,
      top: 410 - CLEARANCE - 22,
    });
  });

  it('stays inside the screen edges when the runner is at one', () => {
    expect(nearRunner(toast, runner(1250, 440), [], desktop, false).left).toBe(1062);
  });

  it('moves to just right of the caption lines it would cover, at the same height, never past them', () => {
    const placed = nearRunner(toast, runner(420, 270), headline, desktop, false);
    expect(placed).toEqual({ left: 538, top: 200 });
    expect(placed.left).toBeLessThanOrEqual(Math.max(...headline.map((line) => line.right)) + 8);
  });

  it('flips below the runner when no spot beside the caption fits on the screen', () => {
    const across = [{ left: 18, right: 1262, top: 300, bottom: 340 }];
    expect(nearRunner(toast, runner(600, 380), across, desktop, false)).toEqual({ left: 500, top: 380 + CLEARANCE });
  });

  it('flips below a runner too high for the toast to fit above it', () => {
    expect(nearRunner(toast, runner(700, 100), [], desktop, false)).toEqual({ left: 600, top: 100 + CLEARANCE });
  });

  it('places as above when the caption is hidden', () => {
    expect(nearRunner(toast, runner(420, 270), [], desktop, false)).toEqual({ left: 320, top: 200 });
  });

  describe('where a toast may not share a row with the caption, as on phone sideways', () => {
    const phone = { left: 18, right: 834, top: 64, bottom: 307 };
    const small = { width: 160, height: 18 };
    const line = { left: 18, right: 300, top: 150, bottom: 169 };

    it('sits a row below the counter instead of beside it', () => {
      expect(nearRunner(small, runner(400, 230), [line], phone, true)).toEqual({ left: 320, top: 177 });
    });

    it('sits beside the same line where rows may be shared', () => {
      expect(nearRunner(small, runner(400, 230), [line], phone, false)).toEqual({
        left: 320,
        top: 200 - CLEARANCE - 18,
      });
    });

    it('flips below the runner when a row below the counter would cover its head', () => {
      expect(nearRunner(small, runner(400, 215), [line], phone, true)).toEqual({ left: 320, top: 215 + CLEARANCE });
    });
  });
});
