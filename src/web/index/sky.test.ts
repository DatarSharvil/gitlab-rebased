import { describe, expect, it } from 'vitest';
import { contrast, screened } from '../testing/contrast';
import { coverStage } from './frames/coverStage';
import { BG, INK, MUTED_INK, type Rgb, TANUKI_ORANGE } from './palette';
import { coverOf, skyOf } from './sky';
import type { FrameStage } from './stage';
import { worldOf } from './world';

const STORY: FrameStage[] = [coverStage(), { label: 'a room', side: 'right', road: 5 }];

describe('the sunset', () => {
  it.each([
    ['a wide screen', 1280, [0.2, 0.8], 26],
    ['a phone', 390, [0, 1], -20],
  ] as const)('keeps the cover’s centred copy readable over the sky on %s', (_, width, [from, to], below) => {
    const world = worldOf(STORY, width);
    const sky = skyOf(world);
    const { camera } = coverOf(world);
    const unreadable = new Set<string>();
    for (let row = 0; row < Math.min(sky.rows, camera + below); row++) {
      for (let column = Math.floor(world.columns * from); column < world.columns * to; column++) {
        const at = (row * sky.columns + column) * 4;
        const ground = [...sky.pixels.slice(at, at + 3)] as unknown as Rgb;
        for (const text of [INK, MUTED_INK, TANUKI_ORANGE]) {
          if (contrast(screened(text, ground), screened(BG, ground)) < 4.5) unreadable.add(ground.join(','));
        }
      }
    }
    expect([...unreadable]).toEqual([]);
  });
});
