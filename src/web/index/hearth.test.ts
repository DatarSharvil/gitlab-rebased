import { describe, expect, it } from 'vitest';
import { coverStage } from './frames/coverStage';
import { hearthLanded, hearthOf } from './hearth';
import { artPixel, type FrameStage, stageGeometry } from './stage';
import { stagePhases } from './timeline';

const START: FrameStage = { label: 'the start', side: 'right', road: 5, hearth: { x: 2, y: 5 } };
const STAGES = [coverStage(), START];
const DESKTOP = stageGeometry(1440, 900);
const PHONE = stageGeometry(390, 844);
const ROOM_X = DESKTOP.right;

const at = (frame: number, progress: number, stages = STAGES, geometry = DESKTOP) =>
  hearthOf(stages, frame, stagePhases(progress), geometry, ROOM_X);

describe('the hearth', () => {
  it('burns large beneath the cover’s title, centred, on any screen', () => {
    for (const geometry of [DESKTOP, PHONE]) {
      const cover = hearthOf(STAGES, 0, stagePhases(1), geometry, geometry.right);
      expect(cover).toMatchObject({
        x: geometry.width / 2,
        alpha: 1,
        pixel: artPixel(geometry) * 3,
        spark: artPixel(geometry),
      });
      expect(cover?.y).toBeGreaterThan(geometry.height * 0.85);
    }
  });

  it('shrinks and travels to the first room’s place for it as the reader scrolls on', () => {
    const steps = [0, 0.2, 0.35, 0.5].map((progress) => at(1, progress));
    const xs = steps.map((hearth) => hearth?.x ?? 0);
    const pixels = steps.map((hearth) => hearth?.pixel ?? 0);
    for (let index = 1; index < steps.length; index++) {
      expect(xs[index]).toBeGreaterThanOrEqual(xs[index - 1] ?? 0);
      expect(pixels[index]).toBeLessThanOrEqual(pixels[index - 1] ?? 0);
    }
    expect(steps.at(-1)).toMatchObject({
      x: ROOM_X + 2 * DESKTOP.unit,
      y: DESKTOP.middle + 5 * DESKTOP.unit,
      pixel: artPixel(DESKTOP),
      alpha: 1,
    });
  });

  it('hands over to the room’s own fire once it lands, and never burns past the first room', () => {
    expect(hearthLanded(stagePhases(0.5).arrive)).toBe(false);
    expect(hearthLanded(stagePhases(0.6).arrive)).toBe(true);
    expect(at(1, 0.6)).toBeUndefined();
    expect(at(2, 0)).toBeUndefined();
  });

  it('dies down instead when the first room has no fire to keep', () => {
    const bare = [coverStage(), { ...START, hearth: undefined }];
    expect(at(1, 0.3, bare)?.alpha).toBeLessThan(1);
    expect(at(1, 0.6, bare)?.alpha).toBe(0);
  });

  it('only burns on a story that opens on the cover', () => {
    expect(at(0, 0, [START])).toBeUndefined();
  });
});
